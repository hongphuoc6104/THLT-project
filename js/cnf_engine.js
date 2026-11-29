/**
 * CNFEngine — Bộ máy Văn phạm Phi ngữ cảnh (CFG) & Chuyển đổi Dạng chuẩn Chomsky (CNF)
 * Đề tài 8: Đọc vào văn phạm và chuyển về dạng chuẩn Chomsky từng bước
 * (Loại bỏ ký hiệu vô ích, luật sinh ε, luật sinh đơn vị) + Phân tích CYK khôi phục cây cú pháp gốc.
 * Căn cứ lý thuyết: Tin học lý thuyết — Chương V (GV: Phạm Xuân Hiền).
 */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  if (typeof window !== 'undefined') {
    window.CNFEngine = api;
  }
  if (root && typeof root === 'object') {
    root.CNFEngine = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const EPSILON = 'ε';
  const EPSILON_ALIASES = new Set(['ε', 'ϵ', 'λ', 'epsilon', 'EPSILON', 'lambda']);

  // ---------------------------------------------------------------------------
  // 1. Ký hiệu & Định dạng hiển thị
  // ---------------------------------------------------------------------------

  function formatSymbol(sym) {
    if (sym === null || sym === undefined) return '';
    const s = String(sym);
    if (s.startsWith('C_') && s.length > 2) {
      const inner = s.slice(2);
      if (inner.length === 1 && /^[a-zA-Z0-9]$/.test(inner)) {
        return s;
      }
      return `C[${inner}]`;
    }
    return s;
  }

  function isHelperVarName(sym, helperMap) {
    if (!sym) return false;
    if (helperMap) {
      if (helperMap.s0 && sym === helperMap.s0) return true;
      if (helperMap.binHelpers && Object.prototype.hasOwnProperty.call(helperMap.binHelpers, sym)) return true;
      if (helperMap.termWrappers) {
        for (const k of Object.keys(helperMap.termWrappers)) {
          if (helperMap.termWrappers[k] === sym) return true;
        }
      }
      return false;
    }
    return /^C_/.test(sym) || /^D\d+$/.test(sym);
  }

  function formatRhsToken(sym, varSet, wordMode) {
    if (sym === EPSILON) return EPSILON;
    if (varSet && varSet.has(sym)) return formatSymbol(sym);
    if (wordMode) {
      const escaped = String(sym).replace(/\\/g, '\\\\').replace(/"/g, '\\"');
      return `"${escaped}"`;
    }
    return String(sym);
  }

  function formatRhs(rhs, varSet, wordMode) {
    if (!rhs || rhs.length === 0 || (rhs.length === 1 && rhs[0] === EPSILON)) {
      return EPSILON;
    }
    if (wordMode) {
      return rhs.map((s) => formatRhsToken(s, varSet, true)).join(' ');
    }
    const needsSpace = rhs.some((s) => {
      const disp = formatRhsToken(s, varSet, false);
      return [...disp].length > 1;
    });
    if (needsSpace) {
      return rhs.map((s) => formatRhsToken(s, varSet, false)).join(' ');
    }
    return rhs.map((s) => formatRhsToken(s, varSet, false)).join('');
  }

  function formatSingleRule(prod, grammar) {
    const varSet = new Set((grammar && grammar.variables) || []);
    const wordMode = Boolean(grammar && grammar.wordMode);
    return `${formatSymbol(prod.lhs)} → ${formatRhs(prod.rhs, varSet, wordMode)}`;
  }

  function formatRuleList(grammar) {
    if (!grammar || !grammar.productions || grammar.productions.length === 0) {
      return [];
    }
    return grammar.productions.map((p) => formatSingleRule(p, grammar));
  }

  function formatGrammar(grammar) {
    if (!grammar || !grammar.productions || grammar.productions.length === 0) {
      return '// Ngôn ngữ rỗng L(G) = ∅ (không còn luật sinh)';
    }
    const varSet = new Set(grammar.variables || []);
    const wordMode = Boolean(grammar.wordMode);
    const byLhs = new Map();

    for (const p of grammar.productions) {
      if (!byLhs.has(p.lhs)) byLhs.set(p.lhs, []);
      byLhs.get(p.lhs).push(formatRhs(p.rhs, varSet, wordMode));
    }

    const orderedLhs = [];
    const seen = new Set();
    if (grammar.start && byLhs.has(grammar.start)) {
      orderedLhs.push(grammar.start);
      seen.add(grammar.start);
    }
    for (const v of grammar.variables || []) {
      if (byLhs.has(v) && !seen.has(v)) {
        orderedLhs.push(v);
        seen.add(v);
      }
    }
    for (const v of byLhs.keys()) {
      if (!seen.has(v)) {
        orderedLhs.push(v);
        seen.add(v);
      }
    }

    return orderedLhs
      .map((lhs) => `${formatSymbol(lhs)} → ${byLhs.get(lhs).join(' | ')}`)
      .join('\n');
  }

  // ---------------------------------------------------------------------------
  // 2. Tiện ích tách chuỗi tôn trọng dấu nháy đơn / nháy kép
  // ---------------------------------------------------------------------------

  function stripInlineDoubleSlashComment(line) {
    let inSingle = false;
    let inDouble = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '\\' && (inSingle || inDouble)) {
        i++;
        continue;
      }
      if (ch === '"' && !inSingle) {
        inDouble = !inDouble;
      } else if (ch === "'" && !inDouble) {
        inSingle = !inSingle;
      } else if (!inSingle && !inDouble && ch === '/' && line[i + 1] === '/') {
        return line.slice(0, i);
      }
    }
    return line;
  }

  function splitOutsideQuotes(str, delimiterPredicate) {
    const parts = [];
    let cur = '';
    let inSingle = false;
    let inDouble = false;
    for (let i = 0; i < str.length; i++) {
      const ch = str[i];
      if (ch === '\\' && (inSingle || inDouble)) {
        cur += ch;
        if (i + 1 < str.length) {
          cur += str[i + 1];
          i++;
        }
        continue;
      }
      if (ch === '"' && !inSingle) {
        inDouble = !inDouble;
        cur += ch;
        continue;
      }
      if (ch === "'" && !inDouble) {
        inSingle = !inSingle;
        cur += ch;
        continue;
      }
      if (!inSingle && !inDouble && delimiterPredicate(ch, i, str)) {
        parts.push(cur);
        cur = '';
      } else {
        cur += ch;
      }
    }
    if (inSingle || inDouble) {
      throw new Error(`Lỗi cú pháp văn phạm: Dấu nháy đóng ("..." hoặc '...') chưa khớp trong "${str}".`);
    }
    parts.push(cur);
    return parts;
  }

  function findArrowOutsideQuotes(stmt) {
    let inSingle = false;
    let inDouble = false;
    for (let i = 0; i < stmt.length; i++) {
      const ch = stmt[i];
      if (ch === '\\' && (inSingle || inDouble)) {
        i++;
        continue;
      }
      if (ch === '"' && !inSingle) {
        inDouble = !inDouble;
        continue;
      }
      if (ch === "'" && !inDouble) {
        inSingle = !inSingle;
        continue;
      }
      if (!inSingle && !inDouble) {
        if (stmt.startsWith('::=', i)) return { index: i, len: 3 };
        if (stmt.startsWith('->', i)) return { index: i, len: 2 };
        if (ch === '→') return { index: i, len: 1 };
      }
    }
    return null;
  }

  function hasQuotedTokens(str) {
    let inSingle = false;
    let inDouble = false;
    for (let i = 0; i < str.length; i++) {
      const ch = str[i];
      if (ch === '\\' && (inSingle || inDouble)) {
        i++;
        continue;
      }
      if (ch === '"' && !inSingle) return true;
      if (ch === "'" && !inDouble) return true;
    }
    return false;
  }

  function scanSpacedOrQuotedItems(str) {
    const items = [];
    let i = 0;
    const n = str.length;
    while (i < n) {
      while (i < n && /[\s,]/.test(str[i])) i++;
      if (i >= n) break;
      const ch = str[i];
      if (ch === '"' || ch === "'") {
        const quote = ch;
        i++;
        let val = '';
        let closed = false;
        while (i < n) {
          if (str[i] === '\\' && i + 1 < n) {
            val += str[i + 1];
            i += 2;
            continue;
          }
          if (str[i] === quote) {
            closed = true;
            i++;
            break;
          }
          val += str[i];
          i++;
        }
        if (!closed) {
          throw new Error(`Lỗi cú pháp tiêu đề: Dấu nháy chưa đóng trong "${str}".`);
        }
        items.push({ value: val, quoted: true });
      } else {
        let val = '';
        while (i < n && !/[\s,]/.test(str[i]) && str[i] !== '"' && str[i] !== "'") {
          val += str[i];
          i++;
        }
        if (val) items.push({ value: val, quoted: false });
      }
    }
    return items;
  }

  function scanWordModeRhs(altStr) {
    const tokens = [];
    let i = 0;
    const n = altStr.length;
    while (i < n) {
      while (i < n && /\s/.test(altStr[i])) i++;
      if (i >= n) break;
      const ch = altStr[i];
      if (ch === '"' || ch === "'") {
        const quote = ch;
        i++;
        let val = '';
        let closed = false;
        while (i < n) {
          if (altStr[i] === '\\' && i + 1 < n) {
            val += altStr[i + 1];
            i += 2;
            continue;
          }
          if (altStr[i] === quote) {
            closed = true;
            i++;
            break;
          }
          val += altStr[i];
          i++;
        }
        if (!closed) {
          throw new Error(`Lỗi cú pháp luật sinh: Dấu nháy chưa đóng trong "${altStr}".`);
        }
        tokens.push({ value: val, quoted: true });
      } else if (ch === '<') {
        const closeIdx = altStr.indexOf('>', i + 1);
        if (closeIdx !== -1 && !/\s/.test(altStr.slice(i, closeIdx + 1))) {
          tokens.push({ value: altStr.slice(i, closeIdx + 1), quoted: false });
          i = closeIdx + 1;
        } else {
          tokens.push({ value: '<', quoted: false });
          i++;
        }
      } else {
        let val = '';
        while (i < n && !/\s/.test(altStr[i]) && altStr[i] !== '"' && altStr[i] !== "'") {
          val += altStr[i];
          i++;
        }
        if (val) tokens.push({ value: val, quoted: false });
      }
    }
    return tokens;
  }

  // ---------------------------------------------------------------------------
  // 3. Phân tích Văn phạm CFG (parseGrammar) & Kiểm tra Chomsky Loại 2
  // ---------------------------------------------------------------------------

  function validateLhsType2(lhsRaw, wordMode, allLhsRaws, allRhsRaws) {
    if (!lhsRaw) {
      throw new Error('Lỗi văn phạm: Vế trái luật sinh không được để trống.');
    }
    if (EPSILON_ALIASES.has(lhsRaw)) {
      throw new Error(
        `Vi phạm văn phạm phi ngữ cảnh CFG (Loại 2 Chomsky): Vế trái "${lhsRaw}" là chuỗi rỗng ε, không phải biến đơn (thuộc văn phạm Loại 0).`
      );
    }
    if (/\s/.test(lhsRaw)) {
      throw new Error(
        `Vi phạm văn phạm phi ngữ cảnh CFG (Loại 2 Chomsky): Vế trái "${lhsRaw}" chứa nhiều ký hiệu (thuộc văn phạm Loại 0 / Loại 1 cảm ngữ cảnh, không phải CFG Loại 2).`
      );
    }
    if (lhsRaw.includes('"') || lhsRaw.includes("'")) {
      throw new Error(
        `Vi phạm văn phạm phi ngữ cảnh CFG (Loại 2 Chomsky): Vế trái "${lhsRaw}" chứa ký hiệu kết thúc đặt trong nháy (thuộc văn phạm Loại 0 / Loại 1).`
      );
    }

    if (wordMode) {
      const isAngleVar = /^<[^<>]+>$/.test(lhsRaw);
      const isWordVar = /^[\p{L}_][\p{L}\p{N}_'-]*$/u.test(lhsRaw);
      if (!isAngleVar && !isWordVar) {
        throw new Error(
          `Vi phạm văn phạm phi ngữ cảnh CFG (Loại 2 Chomsky): Vế trái "${lhsRaw}" không phải là một biến hợp lệ (thuộc văn phạm Loại 0 / Loại 1).`
        );
      }
      return;
    }

    // Chế độ compact: biến hợp lệ là 1 chữ cái in hoa ASCII theo sau tùy chọn bởi chữ số / dấu phẩy / chỉ số dưới
    // (Ví dụ: S, A, B, A1, A2, S0, S', A_1, C_a). Các chuỗi như AB, aS, Ba, aB đều là nhiều ký hiệu (Loại 0 / Loại 1)!
    const validCompactVar = /^(?:[A-Z](?:_[a-zA-Z0-9]+|[0-9]+|'+)?|C_.+)$/;
    if (!validCompactVar.test(lhsRaw)) {
      throw new Error(
        `Vi phạm văn phạm phi ngữ cảnh CFG (Loại 2 Chomsky): Vế trái "${lhsRaw}" không phải một biến đơn duy nhất (văn phạm có dạng αAβ → γ thuộc Loại 0 / Loại 1 cảm ngữ cảnh, không phải CFG Loại 2).`
      );
    }
  }

  function detectWordMode(explicitMode, rawRules) {
    if (explicitMode === 'word') return true;
    if (explicitMode === 'compact') return false;

    for (const r of rawRules) {
      if (hasQuotedTokens(r.lhs) || hasQuotedTokens(r.rhs)) {
        return true;
      }
    }

    const lhsList = rawRules.map((r) => r.lhs);
    const hasSingleCharAsciiUpperLhs = lhsList.some((l) => /^[A-Z]$/.test(l));
    const hasCompactConcatRhs = rawRules.some((r) => /[a-z][A-Z]|[A-Z]{2}/.test(r.rhs));

    for (const lhs of lhsList) {
      if (/\s/.test(lhs) || EPSILON_ALIASES.has(lhs)) continue;
      if (/^<[^<>]+>$/.test(lhs)) return true;
      // Có ký tự chữ Unicode ngoài ASCII (ví dụ: Chiêu, Lệnh, LâuĐài, Câu, PhóTừ, ĐơnChiêu)
      if (/[^\x00-\x7F]/.test(lhs) && /\p{L}/u.test(lhs)) {
        return true;
      }
      // Chứa chữ thường ASCII ở vế trái:
      if (/[a-z]/.test(lhs)) {
        // Bắt đầu bằng chữ thường (như aS, ab, a) -> là lỗi Loại 0 / Loại 1 ở compact mode, KHÔNG bật wordMode!
        if (/^[a-z]/.test(lhs)) continue;
        // Dạng 2 ký tự [A-Z][a-z] (như Ba -> aB) đi kèm biến đơn [A-Z] -> lỗi Loại 1 cảm ngữ cảnh!
        if (/^[A-Z][a-z]$/.test(lhs) && (hasSingleCharAsciiUpperLhs || hasCompactConcatRhs)) {
          continue;
        }
        // Tên biến từ tiếng Anh kiểu Expr, Term, Factor, Stmt (tối thiểu 2 ký tự bắt đầu bằng chữ hoa)
        if (/^[A-Z][a-zA-Z0-9_]*$/.test(lhs) && !lhs.startsWith('C_')) {
          return true;
        }
      }
    }

    return false;
  }

  function parseGrammar(inputText) {
    if (typeof inputText !== 'string') {
      throw new Error('Đầu vào parseGrammar phải là chuỗi văn bản mô tả văn phạm.');
    }

    const lines = inputText.replace(/\r\n?/g, '\n').split('\n');
    let explicitMode = null;
    let explicitStart = null;
    const declaredVars = [];
    const declaredTerms = [];
    const ruleStatements = [];

    const headerRegex = /^(mode|start|variables|nonterminals|terminals)\s*:(?!=)\s*(.*)$/i;

    for (const rawLine of lines) {
      const trimmedLeft = rawLine.trim();
      if (!trimmedLeft) continue;
      if (trimmedLeft.startsWith('#') || trimmedLeft.startsWith('//')) continue;

      const cleanedLine = stripInlineDoubleSlashComment(rawLine).trim();
      if (!cleanedLine) continue;

      const headerMatch = !findArrowOutsideQuotes(cleanedLine) ? cleanedLine.match(headerRegex) : null;
      if (headerMatch) {
        const key = headerMatch[1].toLowerCase();
        const val = headerMatch[2].trim();
        if (key === 'mode') {
          const m = val.toLowerCase();
          if (m === 'word' || m === 'compact') {
            explicitMode = m;
          } else {
            throw new Error(`Giá trị tiêu đề Mode không hợp lệ: "${val}" (chỉ hỗ trợ "word" hoặc "compact").`);
          }
        } else if (key === 'start') {
          const items = scanSpacedOrQuotedItems(val);
          if (items.length !== 1) {
            throw new Error(`Tiêu đề Start phải chỉ định đúng 1 ký hiệu bắt đầu, nhận được: "${val}".`);
          }
          explicitStart = items[0].value;
        } else if (key === 'variables' || key === 'nonterminals') {
          for (const item of scanSpacedOrQuotedItems(val)) {
            if (item.value && !EPSILON_ALIASES.has(item.value)) {
              declaredVars.push(item.value);
            }
          }
        } else if (key === 'terminals') {
          for (const item of scanSpacedOrQuotedItems(val)) {
            if (item.value && (item.quoted || !EPSILON_ALIASES.has(item.value))) {
              declaredTerms.push(item.value);
            }
          }
        }
        continue;
      }

      const semiChunks = splitOutsideQuotes(cleanedLine, (ch) => ch === ';');
      for (let chunkIdx = 0; chunkIdx < semiChunks.length; chunkIdx++) {
        const chunk = semiChunks[chunkIdx].trim();
        if (!chunk) continue;
        // Hỗ trợ dòng tiếp nối bắt đầu bằng | hoặc ∣ cho luật sinh nhiều dòng
        if (
          chunkIdx === 0 &&
          (chunk.startsWith('|') || chunk.startsWith('∣') || chunk.startsWith('\uf07c')) &&
          !findArrowOutsideQuotes(chunk) &&
          ruleStatements.length > 0
        ) {
          ruleStatements[ruleStatements.length - 1] += ' ' + chunk;
        } else {
          ruleStatements.push(chunk);
        }
      }
    }

    if (ruleStatements.length === 0) {
      throw new Error('Văn phạm rỗng: Vui lòng nhập ít nhất một luật sinh CFG (ví dụ: S -> AB | a).');
    }

    const rawRules = [];
    for (const stmt of ruleStatements) {
      const arrow = findArrowOutsideQuotes(stmt);
      if (!arrow) {
        throw new Error(
          `Lỗi cú pháp văn phạm: Thiếu mũi tên suy dẫn (->, →, ::=) trong luật "${stmt}".`
        );
      }
      const lhs = stmt.slice(0, arrow.index).trim();
      const rhs = stmt.slice(arrow.index + arrow.len).trim();
      rawRules.push({ lhs, rhs, raw: stmt });
    }

    const wordMode = detectWordMode(explicitMode, rawRules);

    const allLhsRaws = rawRules.map((r) => r.lhs);
    const allRhsRaws = rawRules.map((r) => r.rhs);
    for (const r of rawRules) {
      validateLhsType2(r.lhs, wordMode, allLhsRaws, allRhsRaws);
    }

    if (explicitStart !== null) {
      validateLhsType2(explicitStart, wordMode, allLhsRaws, allRhsRaws);
    }

    const varOrder = [];
    const varSet = new Set();
    const addVar = (v) => {
      if (!v || v === EPSILON) return;
      if (!varSet.has(v)) {
        varSet.add(v);
        varOrder.push(v);
      }
    };

    if (explicitStart) addVar(explicitStart);
    for (const v of declaredVars) addVar(v);
    for (const r of rawRules) addVar(r.lhs);

    const start = explicitStart || rawRules[0].lhs;

    const termOrder = [];
    const termSet = new Set();
    const declaredTermSet = new Set(declaredTerms);
    const addTerm = (t) => {
      if (t === '' || t === null || t === undefined || t === EPSILON) return;
      if (!termSet.has(t)) {
        termSet.add(t);
        termOrder.push(t);
      }
    };
    for (const t of declaredTerms) {
      if (varSet.has(t)) {
        throw new Error(`Xung đột bộ chữ: Ký hiệu "${t}" vừa thuộc tập biến V vừa thuộc tập kết thúc T (vi phạm V ∩ T = ∅).`);
      }
      addTerm(t);
    }

    // Trong chế độ compact, chỉ khớp đa ký tự cho biến đã khai báo ở vế trái / Variables: (ví dụ A1, A2, S0)
    // hoặc ký hiệu kết thúc đa ký tự trong Terminals: để A1B (khi A1 không phải biến LHS) tách đúng thành ['A', '1', 'B']!
    const multiCharKnownVars = [...varSet].filter((v) => [...v].length > 1).sort((a, b) => b.length - a.length);
    const multiCharDeclaredTerms = [...declaredTermSet]
      .filter((t) => [...t].length > 1)
      .sort((a, b) => b.length - a.length);

    const productions = [];
    const prodDedup = new Set();

    for (const r of rawRules) {
      const alts = splitOutsideQuotes(r.rhs, (ch) => ch === '|' || ch === '∣' || ch === '\uf07c');
      for (const rawAlt of alts) {
        const alt = rawAlt.trim();
        let rhsSymbols = [];

        if (alt === '' || EPSILON_ALIASES.has(alt)) {
          rhsSymbols = [EPSILON];
        } else if (wordMode) {
          const scanned = scanWordModeRhs(alt);
          for (const tok of scanned) {
            if (tok.quoted) {
              if (tok.value === '') {
                rhsSymbols.push(EPSILON);
              } else {
                if (varSet.has(tok.value)) {
                  throw new Error(
                    `Xung đột bộ chữ trong chế độ từ (wordMode): "${tok.value}" vừa được định nghĩa là biến ở vế trái vừa đặt trong nháy kép làm ký hiệu kết thúc.`
                  );
                }
                addTerm(tok.value);
                rhsSymbols.push(tok.value);
              }
            } else if (EPSILON_ALIASES.has(tok.value)) {
              rhsSymbols.push(EPSILON);
            } else if (varSet.has(tok.value)) {
              rhsSymbols.push(tok.value);
            } else {
              addTerm(tok.value);
              rhsSymbols.push(tok.value);
            }
          }
        } else {
          // Chế độ compact: hỗ trợ cả viết liền (aSbS, A1B, 0S1) lẫn cách khoảng trắng (# S, [ S ⊃ S ])
          const chunks = alt.split(/\s+/).filter(Boolean);
          for (const chunk of chunks) {
            if (EPSILON_ALIASES.has(chunk)) {
              rhsSymbols.push(EPSILON);
              continue;
            }
            let pos = 0;
            while (pos < chunk.length) {
              let matchedToken = null;
              let matchedIsVar = false;

              for (const mv of multiCharKnownVars) {
                if (chunk.startsWith(mv, pos)) {
                  matchedToken = mv;
                  matchedIsVar = true;
                  break;
                }
              }
              if (!matchedToken) {
                for (const mt of multiCharDeclaredTerms) {
                  if (chunk.startsWith(mt, pos)) {
                    matchedToken = mt;
                    matchedIsVar = false;
                    break;
                  }
                }
              }
              if (!matchedToken) {
                for (const eps of ['epsilon', 'EPSILON', 'lambda']) {
                  if (chunk.startsWith(eps, pos)) {
                    matchedToken = EPSILON;
                    pos += eps.length;
                    break;
                  }
                }
                if (matchedToken === EPSILON) {
                  rhsSymbols.push(EPSILON);
                  continue;
                }
              }

              if (matchedToken) {
                if (matchedIsVar) {
                  addVar(matchedToken);
                } else {
                  addTerm(matchedToken);
                }
                rhsSymbols.push(matchedToken);
                pos += matchedToken.length;
                continue;
              }

              const cp = String.fromCodePoint(chunk.codePointAt(pos));
              pos += cp.length;

              if (EPSILON_ALIASES.has(cp)) {
                rhsSymbols.push(EPSILON);
              } else if (varSet.has(cp)) {
                rhsSymbols.push(cp);
              } else if (/^[A-Z]$/.test(cp) && !declaredTermSet.has(cp)) {
                // Theo quy ước Chương V (Slide 4, Slide 15, Bài 5d): chữ cái in hoa ASCII chưa có luật sinh vẫn thuộc V
                addVar(cp);
                rhsSymbols.push(cp);
              } else {
                addTerm(cp);
                rhsSymbols.push(cp);
              }
            }
          }
        }

        // Rút gọn ε trong phép nối chuỗi: a ε b -> a b; ε ε -> ε
        const nonEps = rhsSymbols.filter((s) => s !== EPSILON);
        const normalizedRhs = nonEps.length === 0 ? [EPSILON] : nonEps;

        const key = `${r.lhs}\0${normalizedRhs.join('\0')}`;
        if (!prodDedup.has(key)) {
          prodDedup.add(key);
          const id = `p${productions.length + 1}`;
          productions.push({
            id,
            lhs: r.lhs,
            rhs: normalizedRhs,
            prov: {
              origLhs: r.lhs,
              origRhs: [...normalizedRhs],
              keptIndices:
                normalizedRhs.length === 1 && normalizedRhs[0] === EPSILON
                  ? []
                  : normalizedRhs.map((_, idx) => idx),
              unitChain: [r.lhs],
              chainSteps: []
            }
          });
        }
      }
    }

    // Đảm bảo start đứng đầu danh sách biến V để hiển thị nhất quán
    const orderedVars = [start, ...varOrder.filter((v) => v !== start)];

    return {
      start,
      variables: orderedVars,
      terminals: termOrder,
      productions,
      wordMode,
      chomskyType: 'Type-2 (CFG)'
    };
  }

  // ---------------------------------------------------------------------------
  // 4. Sao chép & Chuẩn hóa đối tượng Grammar nội bộ
  // ---------------------------------------------------------------------------

  function cloneProv(prov, fallbackLhs, fallbackRhs) {
    if (!prov) {
      const isEps = fallbackRhs.length === 1 && fallbackRhs[0] === EPSILON;
      return {
        origLhs: fallbackLhs,
        origRhs: [...fallbackRhs],
        keptIndices: isEps ? [] : fallbackRhs.map((_, i) => i),
        unitChain: [fallbackLhs],
        chainSteps: []
      };
    }
    return {
      origLhs: prov.origLhs,
      origRhs: [...(prov.origRhs || fallbackRhs)],
      keptIndices: [...(prov.keptIndices || [])],
      unitChain: [...(prov.unitChain || [fallbackLhs])],
      chainSteps: (prov.chainSteps || []).map((cs) => ({
        origLhs: cs.origLhs,
        origRhs: [...cs.origRhs],
        keptIndices: [...cs.keptIndices],
        isS0Wrapper: Boolean(cs.isS0Wrapper)
      })),
      isS0Wrapper: Boolean(prov.isS0Wrapper),
      isHelper: Boolean(prov.isHelper),
      isTermWrapper: Boolean(prov.isTermWrapper),
      isBinHelper: Boolean(prov.isBinHelper),
      wrappedTerminal: prov.wrappedTerminal
    };
  }

  function cloneGrammar(g) {
    return {
      start: g.start,
      variables: [...(g.variables || [])],
      terminals: [...(g.terminals || [])],
      wordMode: Boolean(g.wordMode),
      chomskyType: g.chomskyType || 'Type-2 (CFG)',
      productions: (g.productions || []).map((p, idx) => {
        const normRhs = !p.rhs || p.rhs.length === 0 ? [EPSILON] : [...p.rhs];
        return {
          id: p.id || `p${idx + 1}`,
          lhs: p.lhs,
          rhs: normRhs,
          prov: cloneProv(p.prov, p.lhs, normRhs)
        };
      })
    };
  }

  function reindexProductions(prods) {
    return prods.map((p, i) => ({
      ...p,
      id: `p${i + 1}`
    }));
  }

  function emptyMeta() {
    return {
      nullable: [],
      unitPairs: [],
      generating: [],
      reachable: [],
      deadVars: [],
      unreachableVars: [],
      newHelpers: []
    };
  }

  function uniqueHelperName(base, usedSet) {
    if (!usedSet.has(base)) {
      usedSet.add(base);
      return base;
    }
    let k = 1;
    while (usedSet.has(`${base}_${k}`)) k++;
    const name = `${base}_${k}`;
    usedSet.add(name);
    return name;
  }

  // ---------------------------------------------------------------------------
  // 5. Các giải thuật biến đổi từng bước theo Chương V (GV Phạm Xuân Hiền)
  // ---------------------------------------------------------------------------

  /**
   * Tính tập Nullable và cây chứng nhân rỗng ngắn nhất (nullWitness) cho từng biến sinh được ε.
   */
  function computeNullableInfo(grammar) {
    const nullableSet = new Set();
    const nullableOrder = [];
    const nullWitness = new Map(); // var -> { lhs, rhs }

    let changed = true;
    while (changed) {
      changed = false;
      for (const p of grammar.productions) {
        if (nullableSet.has(p.lhs)) continue;
        const isDirectEps = p.rhs.length === 0 || (p.rhs.length === 1 && p.rhs[0] === EPSILON);
        if (isDirectEps) {
          nullableSet.add(p.lhs);
          nullableOrder.push(p.lhs);
          nullWitness.set(p.lhs, { lhs: p.lhs, rhs: [EPSILON] });
          changed = true;
        } else if (p.rhs.every((sym) => sym === EPSILON || nullableSet.has(sym))) {
          nullableSet.add(p.lhs);
          nullableOrder.push(p.lhs);
          nullWitness.set(p.lhs, { lhs: p.lhs, rhs: [...p.rhs] });
          changed = true;
        }
      }
    }

    // Ưu tiên nhân chứng trực tiếp A -> ε nếu một biến vừa có dẫn xuất gián tiếp vừa có A -> ε trực tiếp
    for (const p of grammar.productions) {
      if (p.rhs.length === 1 && p.rhs[0] === EPSILON) {
        nullWitness.set(p.lhs, { lhs: p.lhs, rhs: [EPSILON] });
      }
    }

    const ordered = grammar.variables.filter((v) => nullableSet.has(v));
    for (const v of nullableOrder) {
      if (!ordered.includes(v)) ordered.push(v);
    }

    return { nullableSet, nullable: ordered, nullWitness };
  }

  /**
   * Bước bọc S0 -> S: chạy khi start xuất hiện ở vế phải và start ∈ Nullable.
   */
  function runWrapStartStep(grammar, usedSymbols) {
    const g = cloneGrammar(grammar);
    const meta = emptyMeta();
    const { nullableSet } = computeNullableInfo(g);
    const startOnRhs = g.productions.some((p) => p.rhs.includes(g.start));
    const needsWrap = startOnRhs && nullableSet.has(g.start);

    if (!needsWrap) {
      const reason = !startOnRhs
        ? `Ký hiệu bắt đầu "${formatSymbol(g.start)}" không xuất hiện ở vế phải`
        : `Ký hiệu bắt đầu "${formatSymbol(g.start)}" không sinh chuỗi rỗng ε`;
      return {
        grammar: g,
        s0: null,
        meta,
        summary: `${reason} — giữ nguyên ký hiệu bắt đầu "${formatSymbol(g.start)}".`
      };
    }

    let candidate = 'S0';
    let suffix = 0;
    while (usedSymbols.has(candidate)) {
      suffix++;
      candidate = `S${suffix}`;
    }
    usedSymbols.add(candidate);

    const oldStart = g.start;
    const s0Prod = {
      id: 'p0',
      lhs: candidate,
      rhs: [oldStart],
      prov: {
        origLhs: candidate,
        origRhs: [oldStart],
        keptIndices: [0],
        unitChain: [candidate],
        chainSteps: [],
        isS0Wrapper: true,
        isHelper: true
      }
    };

    g.start = candidate;
    g.variables = [candidate, ...g.variables];
    g.productions = reindexProductions([s0Prod, ...g.productions]);
    meta.newHelpers = [candidate];

    return {
      grammar: g,
      s0: candidate,
      meta,
      summary: `"${formatSymbol(oldStart)}" vừa nằm ở vế phải vừa sinh được ε → thêm biến bắt đầu mới ${candidate} → ${formatSymbol(oldStart)}.`
    };
  }

  /**
   * Định lý 5.3: Loại bỏ luật sinh ε.
   */
  function runEliminateEpsilonStep(grammar) {
    const g = cloneGrammar(grammar);
    const meta = emptyMeta();
    const { nullableSet, nullable } = computeNullableInfo(g);
    meta.nullable = nullable;

    if (nullable.length === 0) {
      return {
        grammar: g,
        meta,
        summary: 'Nullable = ∅ — văn phạm không có biến rỗng, giữ nguyên tập luật sinh.'
      };
    }

    const candidatesByKey = new Map(); // key -> { prod, omittedCount }
    const insertOrder = [];

    const considerProd = (lhs, rhs, prov, omittedCount) => {
      const key = `${lhs}\0${rhs.join('\0')}`;
      if (!candidatesByKey.has(key)) {
        candidatesByKey.set(key, { lhs, rhs, prov, omittedCount });
        insertOrder.push(key);
      } else {
        const existing = candidatesByKey.get(key);
        if (omittedCount < existing.omittedCount) {
          existing.prov = prov;
          existing.omittedCount = omittedCount;
        }
      }
    };

    for (const p of g.productions) {
      if (p.rhs.length === 1 && p.rhs[0] === EPSILON) {
        continue;
      }

      const n = p.rhs.length;
      const nullIndices = [];
      for (let i = 0; i < n; i++) {
        if (nullableSet.has(p.rhs[i])) {
          nullIndices.push(i);
        }
      }

      const k = nullIndices.length;
      if (k === 0) {
        considerProd(p.lhs, [...p.rhs], cloneProv(p.prov, p.lhs, p.rhs), 0);
        continue;
      }

      // Duyệt mặt nạ từ giữ nhiều ký hiệu nhất đến lược bỏ nhiều nhất
      const totalMasks = 1 << k;
      for (let mask = totalMasks - 1; mask >= 0; mask--) {
        const omittedPosSet = new Set();
        for (let bit = 0; bit < k; bit++) {
          if (((mask >> bit) & 1) === 0) {
            omittedPosSet.add(nullIndices[bit]);
          }
        }

        const newRhs = [];
        const newKeptOrigIndices = [];
        const prevKept = p.prov ? p.prov.keptIndices : p.rhs.map((_, idx) => idx);

        for (let i = 0; i < n; i++) {
          if (!omittedPosSet.has(i)) {
            newRhs.push(p.rhs[i]);
            if (prevKept && i < prevKept.length) {
              newKeptOrigIndices.push(prevKept[i]);
            }
          }
        }

        if (newRhs.length === 0) {
          continue; // Không giữ trường hợp tất cả α_i = ε ở bước tổ hợp
        }

        const nextProv = cloneProv(p.prov, p.lhs, p.rhs);
        nextProv.keptIndices = newKeptOrigIndices;
        const origLen = nextProv.origRhs ? nextProv.origRhs.length : n;
        const omittedCount = Math.max(0, origLen - newKeptOrigIndices.length);
        considerProd(p.lhs, newRhs, nextProv, omittedCount);
      }
    }

    const newProds = insertOrder.map((k) => {
      const item = candidatesByKey.get(k);
      return {
        id: '',
        lhs: item.lhs,
        rhs: item.rhs,
        prov: item.prov
      };
    });

    const startOnNewRhs = newProds.some((p) => p.rhs.includes(g.start));
    let keptStartEps = false;
    if (nullableSet.has(g.start) && !startOnNewRhs) {
      keptStartEps = true;
      newProds.push({
        id: '',
        lhs: g.start,
        rhs: [EPSILON],
        prov: {
          origLhs: g.start,
          origRhs: [EPSILON],
          keptIndices: [],
          unitChain: [g.start],
          chainSteps: [],
          isS0Wrapper: false
        }
      });
    }

    g.productions = reindexProductions(newProds);
    const nullDisplay = nullable.map(formatSymbol).join(', ');
    const epsNote = keptStartEps ? `; giữ lại ${formatSymbol(g.start)} → ε do ε ∈ L(G)` : '';

    return {
      grammar: g,
      meta,
      summary: `Nullable = {${nullDisplay}} — sinh tổ hợp vế phải và khử toàn bộ luật ε nội bộ${epsNote}.`
    };
  }

  /**
   * Định lý 5.4: Loại bỏ luật sinh đơn vị A -> B (bao đóng phản xạ bắc cầu Δ_A).
   */
  function runEliminateUnitStep(grammar) {
    const g = cloneGrammar(grammar);
    const meta = emptyMeta();
    const varSet = new Set(g.variables);

    const isUnitProd = (p) => p.rhs.length === 1 && varSet.has(p.rhs[0]);

    const unitAdj = new Map();
    for (const v of g.variables) unitAdj.set(v, []);
    for (const p of g.productions) {
      if (isUnitProd(p)) {
        if (!unitAdj.has(p.lhs)) unitAdj.set(p.lhs, []);
        unitAdj.get(p.lhs).push(p);
      }
    }

    const unitPairs = [];
    const deltaByVar = new Map(); // A -> Map(B -> { unitChainVars, chainFrames, omittedCost })

    for (const A of g.variables) {
      const visited = new Map();
      visited.set(A, {
        unitChainVars: [A],
        chainFrames: [],
        omittedCost: 0
      });
      const queue = [A];

      while (queue.length > 0) {
        const curr = queue.shift();
        const currInfo = visited.get(curr);
        const edges = unitAdj.get(curr) || [];

        for (const uProd of edges) {
          const target = uProd.rhs[0];
          const stepFrame = {
            origLhs: uProd.prov.origLhs,
            origRhs: [...uProd.prov.origRhs],
            keptIndices: [...uProd.prov.keptIndices],
            isS0Wrapper: Boolean(uProd.prov.isS0Wrapper)
          };
          const stepOmitted = Math.max(0, stepFrame.origRhs.length - stepFrame.keptIndices.length);
          const nextCost = currInfo.omittedCost + stepOmitted;
          const nextFrames = [...currInfo.chainFrames, ...(uProd.prov.chainSteps || []), stepFrame];
          const nextChainVars = [...currInfo.unitChainVars, target];

          if (!visited.has(target)) {
            visited.set(target, {
              unitChainVars: nextChainVars,
              chainFrames: nextFrames,
              omittedCost: nextCost
            });
            queue.push(target);
          } else {
            const existing = visited.get(target);
            if (
              nextChainVars.length === existing.unitChainVars.length &&
              nextCost < existing.omittedCost
            ) {
              visited.set(target, {
                unitChainVars: nextChainVars,
                chainFrames: nextFrames,
                omittedCost: nextCost
              });
            }
          }
        }
      }

      deltaByVar.set(A, visited);
      for (const B of visited.keys()) {
        if (B !== A) {
          unitPairs.push([A, B]);
        }
      }
    }

    meta.unitPairs = unitPairs;

    if (unitPairs.length === 0 && !g.productions.some(isUnitProd)) {
      return {
        grammar: g,
        meta,
        summary: 'Không có luật sinh đơn vị dạng A → B — giữ nguyên tập luật sinh.'
      };
    }

    const nonUnitByLhs = new Map();
    for (const v of g.variables) nonUnitByLhs.set(v, []);
    for (const p of g.productions) {
      if (!isUnitProd(p)) {
        if (!nonUnitByLhs.has(p.lhs)) nonUnitByLhs.set(p.lhs, []);
        nonUnitByLhs.get(p.lhs).push(p);
      }
    }

    const resultMap = new Map();
    const resultOrder = [];

    for (const A of g.variables) {
      const reachableMap = deltaByVar.get(A) || new Map();
      for (const [B, pathInfo] of reachableMap.entries()) {
        const rulesOfB = nonUnitByLhs.get(B) || [];
        for (const rB of rulesOfB) {
          const combinedProv = cloneProv(rB.prov, rB.lhs, rB.rhs);
          if (B !== A) {
            combinedProv.unitChain = [
              ...pathInfo.unitChainVars.slice(0, -1),
              ...(rB.prov.unitChain || [B])
            ];
            combinedProv.chainSteps = [
              ...pathInfo.chainFrames,
              ...(rB.prov.chainSteps || [])
            ];
          }
          const leafOmitted = Math.max(
            0,
            combinedProv.origRhs.length - combinedProv.keptIndices.length
          );
          const totalScore = pathInfo.chainFrames.length * 10 + pathInfo.omittedCost + leafOmitted;

          const key = `${A}\0${rB.rhs.join('\0')}`;
          if (!resultMap.has(key)) {
            resultMap.set(key, {
              id: '',
              lhs: A,
              rhs: [...rB.rhs],
              prov: combinedProv,
              _score: totalScore
            });
            resultOrder.push(key);
          } else {
            const existing = resultMap.get(key);
            if (totalScore < existing._score) {
              existing.prov = combinedProv;
              existing._score = totalScore;
            }
          }
        }
      }
    }

    g.productions = reindexProductions(
      resultOrder.map((k) => {
        const item = resultMap.get(k);
        return {
          id: '',
          lhs: item.lhs,
          rhs: item.rhs,
          prov: item.prov
        };
      })
    );

    const pairPreview = unitPairs
      .slice(0, 6)
      .map(([u, v]) => `${formatSymbol(u)}⇒*${formatSymbol(v)}`)
      .join(', ');
    const moreText = unitPairs.length > 6 ? `, ... (+${unitPairs.length - 6})` : '';

    return {
      grammar: g,
      meta,
      summary:
        unitPairs.length > 0
          ? `Tính bao đóng Δ_A (${pairPreview}${moreText}), sao chép luật không đơn vị và xóa sạch các luật A → B.`
          : 'Đã loại bỏ luật đơn vị phản xạ A → A.'
    };
  }

  /**
   * Định lý 5.2: Loại bỏ ký hiệu vô ích.
   * BẮT BUỘC chạy Bổ đề 1 (Generating: A =>* w ∈ T*) TRƯỚC,
   * sau đó chạy Bổ đề 2 (Reachable từ start) trên văn phạm đã lọc Bổ đề 1!
   */
  function runEliminateUselessStep(grammar, isPostCheck) {
    const g = cloneGrammar(grammar);
    const meta = emptyMeta();
    const varSet = new Set(g.variables);
    const termSet = new Set(g.terminals);

    // --- Bổ đề 1: Tập biến sinh ra chuỗi kết thúc Generating (V ->* w ∈ T*) ---
    const genSet = new Set();
    let changed = true;
    while (changed) {
      changed = false;
      for (const p of g.productions) {
        if (genSet.has(p.lhs)) continue;
        const allGenOrTerm = p.rhs.every(
          (sym) => sym === EPSILON || termSet.has(sym) || (!varSet.has(sym)) || genSet.has(sym)
        );
        if (allGenOrTerm) {
          genSet.add(p.lhs);
          changed = true;
        }
      }
    }

    const generating = g.variables.filter((v) => genSet.has(v));
    const deadVars = g.variables.filter((v) => !genSet.has(v));
    meta.generating = generating;
    meta.deadVars = deadVars;

    const prodsAfterLemma1 = g.productions.filter(
      (p) => genSet.has(p.lhs) && p.rhs.every((sym) => !varSet.has(sym) || genSet.has(sym))
    );

    // Trường hợp đặc biệt L(G) = ∅: ký hiệu bắt đầu không sinh được chuỗi kết thúc nào
    if (!genSet.has(g.start)) {
      meta.reachable = [];
      meta.unreachableVars = [...generating];
      g.variables = [];
      g.terminals = [];
      g.productions = [];
      return {
        grammar: g,
        meta,
        summary: `Ký hiệu bắt đầu "${formatSymbol(g.start)}" không dẫn xuất ra chuỗi kết thúc nào → Ngôn ngữ rỗng L(G) = ∅.`
      };
    }

    // --- Bổ đề 2: Tập ký hiệu dẫn xuất được từ start trên văn phạm đã lọc Bổ đề 1 ---
    const reachVarSet = new Set([g.start]);
    const reachTermSet = new Set();
    let reachChanged = true;
    while (reachChanged) {
      reachChanged = false;
      for (const p of prodsAfterLemma1) {
        if (!reachVarSet.has(p.lhs)) continue;
        for (const sym of p.rhs) {
          if (sym === EPSILON) continue;
          if (genSet.has(sym)) {
            if (!reachVarSet.has(sym)) {
              reachVarSet.add(sym);
              reachChanged = true;
            }
          } else {
            reachTermSet.add(sym);
          }
        }
      }
    }

    const reachable = generating.filter((v) => reachVarSet.has(v));
    const unreachableVars = generating.filter((v) => !reachVarSet.has(v));
    meta.reachable = reachable;
    meta.unreachableVars = unreachableVars;

    const finalProds = prodsAfterLemma1.filter(
      (p) =>
        reachVarSet.has(p.lhs) &&
        p.rhs.every((sym) => sym === EPSILON || reachVarSet.has(sym) || reachTermSet.has(sym))
    );

    g.variables = [g.start, ...reachable.filter((v) => v !== g.start)];
    g.terminals = g.terminals.filter((t) => reachTermSet.has(t));
    g.productions = reindexProductions(finalProds);

    const removedParts = [];
    if (deadVars.length > 0) {
      removedParts.push(`biến chết (Bổ đề 1): {${deadVars.map(formatSymbol).join(', ')}}`);
    }
    if (unreachableVars.length > 0) {
      removedParts.push(`biến không tới được (Bổ đề 2): {${unreachableVars.map(formatSymbol).join(', ')}}`);
    }

    const summary =
      removedParts.length > 0
        ? `Đã loại bỏ ${removedParts.join(' và ')}; còn lại V' = {${g.variables.map(formatSymbol).join(', ')}}.`
        : isPostCheck
          ? 'Hậu kiểm sau khử ε và đơn vị: Toàn bộ biến còn lại đều hữu ích.'
          : `Mọi biến trong V = {${g.variables.map(formatSymbol).join(', ')}} đều sinh chuỗi kết thúc và dẫn xuất được từ ${formatSymbol(g.start)}.`;

    return {
      grammar: g,
      meta,
      summary
    };
  }

  /**
   * Định lý 5.5 (Bước 2): Cô lập ký hiệu kết thúc trong các luật dài >= 2 bằng biến phụ C_a -> a.
   */
  function runIsolateTerminalsStep(grammar, usedSymbols, termWrappers) {
    const g = cloneGrammar(grammar);
    const meta = emptyMeta();

    if (g.productions.length === 0) {
      return {
        grammar: g,
        meta,
        summary: 'Văn phạm rỗng L(G) = ∅ — không cần cô lập ký hiệu kết thúc.'
      };
    }

    const varSet = new Set(g.variables);
    const newHelpers = [];
    const helperProds = [];
    let replacedCount = 0;

    const getWrapperForTerminal = (term) => {
      if (Object.prototype.hasOwnProperty.call(termWrappers, term)) {
        return termWrappers[term];
      }
      const base = `C_${term}`;
      const helperVar = uniqueHelperName(base, usedSymbols);
      termWrappers[term] = helperVar;
      newHelpers.push(helperVar);
      g.variables.push(helperVar);
      varSet.add(helperVar);
      helperProds.push({
        id: '',
        lhs: helperVar,
        rhs: [term],
        prov: {
          origLhs: helperVar,
          origRhs: [term],
          keptIndices: [0],
          unitChain: [helperVar],
          chainSteps: [],
          isHelper: true,
          isTermWrapper: true,
          wrappedTerminal: term
        }
      });
      return helperVar;
    };

    const updatedProds = g.productions.map((p) => {
      if (p.rhs.length < 2) return p;
      let modified = false;
      const nextRhs = p.rhs.map((sym) => {
        if (sym !== EPSILON && !varSet.has(sym)) {
          modified = true;
          replacedCount++;
          return getWrapperForTerminal(sym);
        }
        return sym;
      });
      if (!modified) return p;
      return {
        ...p,
        rhs: nextRhs
      };
    });

    g.productions = reindexProductions([...updatedProds, ...helperProds]);
    meta.newHelpers = newHelpers;

    const summary =
      newHelpers.length > 0
        ? `Thay ${replacedCount} vị trí ký hiệu kết thúc trong luật dài ≥ 2 bằng ${newHelpers.length} biến phụ: ${newHelpers.map(formatSymbol).join(', ')}.`
        : 'Các luật dài ≥ 2 đã gồm toàn biến — không cần thêm biến phụ C_a.';

    return {
      grammar: g,
      meta,
      summary
    };
  }

  /**
   * Định lý 5.5 (Bước 3): Tách nhị phân các luật dài >= 3 biến bằng D1, D2, ... về chuẩn A -> B C.
   */
  function runBinarizeStep(grammar, usedSymbols, binHelpers) {
    const g = cloneGrammar(grammar);
    const meta = emptyMeta();

    if (g.productions.length === 0) {
      return {
        grammar: g,
        meta,
        summary: 'Văn phạm rỗng L(G) = ∅ — không cần tách nhị phân.'
      };
    }

    let dCounter = 1;
    const allocDVar = () => {
      while (usedSymbols.has(`D${dCounter}`)) {
        dCounter++;
      }
      const name = `D${dCounter}`;
      usedSymbols.add(name);
      dCounter++;
      return name;
    };

    const newHelpers = [];
    const helperProds = [];
    const tailCache = new Map(); // "X2\0X3\0...Xk" -> helperVar D_i
    let splitRuleCount = 0;

    const buildChainForTail = (tailSymbols) => {
      if (tailSymbols.length === 1) return tailSymbols[0];
      const tailKey = tailSymbols.join('\0');
      if (tailCache.has(tailKey)) {
        return tailCache.get(tailKey);
      }

      if (tailSymbols.length === 2) {
        const dVar = allocDVar();
        tailCache.set(tailKey, dVar);
        binHelpers[dVar] = [tailSymbols[0], tailSymbols[1]];
        newHelpers.push(dVar);
        g.variables.push(dVar);
        helperProds.push({
          id: '',
          lhs: dVar,
          rhs: [tailSymbols[0], tailSymbols[1]],
          prov: {
            origLhs: dVar,
            origRhs: [tailSymbols[0], tailSymbols[1]],
            keptIndices: [0, 1],
            unitChain: [dVar],
            chainSteps: [],
            isHelper: true,
            isBinHelper: true
          }
        });
        return dVar;
      }

      // Đặt chỉ số D1 -> B2 D2 -> ... đúng thứ tự trái sang phải của Slide 20
      const dVar = allocDVar();
      tailCache.set(tailKey, dVar);
      newHelpers.push(dVar);
      g.variables.push(dVar);

      const placeholderProd = {
        id: '',
        lhs: dVar,
        rhs: [],
        prov: null
      };
      helperProds.push(placeholderProd);

      const rightVar = buildChainForTail(tailSymbols.slice(1));
      const pair = [tailSymbols[0], rightVar];
      binHelpers[dVar] = pair;
      placeholderProd.rhs = pair;
      placeholderProd.prov = {
        origLhs: dVar,
        origRhs: [...pair],
        keptIndices: [0, 1],
        unitChain: [dVar],
        chainSteps: [],
        isHelper: true,
        isBinHelper: true
      };
      return dVar;
    };

    const coreProds = [];
    const coreDedup = new Set();

    for (const p of g.productions) {
      if (p.rhs.length <= 2) {
        const key = `${p.lhs}\0${p.rhs.join('\0')}`;
        if (!coreDedup.has(key)) {
          coreDedup.add(key);
          coreProds.push(p);
        }
        continue;
      }

      splitRuleCount++;
      const firstSym = p.rhs[0];
      const rightHelper = buildChainForTail(p.rhs.slice(1));
      const binRhs = [firstSym, rightHelper];
      const key = `${p.lhs}\0${binRhs.join('\0')}`;
      if (!coreDedup.has(key)) {
        coreDedup.add(key);
        coreProds.push({
          ...p,
          rhs: binRhs
        });
      }
    }

    g.productions = reindexProductions([...coreProds, ...helperProds]);
    meta.newHelpers = newHelpers;

    const summary =
      newHelpers.length > 0
        ? `Phân rã ${splitRuleCount} luật dài ≥ 3 thành cặp nhị phân bằng ${newHelpers.length} biến phụ (${newHelpers.join(', ')}) — hoàn tất chuẩn Chomsky CNF.`
        : 'Tất cả luật sinh đều đã có độ dài ≤ 2 — đạt chuẩn Chomsky CNF.';

    return {
      grammar: g,
      meta,
      summary
    };
  }

  // ---------------------------------------------------------------------------
  // 6. Kiểm định tiêu chuẩn Chomsky Normal Form (checkCNF)
  // ---------------------------------------------------------------------------

  function validateCNF(grammar) {
    const violations = [];
    if (!grammar) {
      return { isCNF: false, violations: ['Đối tượng văn phạm không tồn tại.'] };
    }

    const varSet = new Set(grammar.variables || []);
    const termSet = new Set(grammar.terminals || []);

    for (const v of varSet) {
      if (termSet.has(v)) {
        violations.push(`Ký hiệu "${v}" vừa thuộc V vừa thuộc T (vi phạm V ∩ T = ∅).`);
      }
    }

    // Ngôn ngữ rỗng L(G) = ∅ không có luật sinh nào được coi là đã tối giản chuẩn CNF hợp lệ
    if (!grammar.productions || grammar.productions.length === 0) {
      return { isCNF: violations.length === 0, violations };
    }

    const startInRhs = grammar.productions.some((p) => p.rhs.includes(grammar.start));

    for (const p of grammar.productions) {
      if (!varSet.has(p.lhs)) {
        violations.push(`Luật ${formatSingleRule(p, grammar)}: vế trái "${p.lhs}" không thuộc V.`);
      }
      if (p.rhs.length === 2) {
        if (!varSet.has(p.rhs[0]) || !varSet.has(p.rhs[1])) {
          violations.push(
            `Luật ${formatSingleRule(p, grammar)}: vế phải độ dài 2 phải gồm đúng 2 biến thuộc V (A → BC).`
          );
        }
      } else if (p.rhs.length === 1) {
        const sym = p.rhs[0];
        if (sym === EPSILON) {
          if (p.lhs !== grammar.start) {
            violations.push(
              `Luật ${formatSingleRule(p, grammar)}: chỉ ký hiệu bắt đầu "${grammar.start}" mới được sinh ε.`
            );
          }
          if (startInRhs) {
            violations.push(
              `Luật ${formatSingleRule(p, grammar)}: "${grammar.start}" sinh ε nhưng vẫn xuất hiện ở vế phải luật khác.`
            );
          }
        } else if (!termSet.has(sym)) {
          violations.push(
            `Luật ${formatSingleRule(p, grammar)}: luật độ dài 1 phải là ký hiệu kết thúc a ∈ T (còn tồn tại luật đơn vị).`
          );
        }
      } else {
        violations.push(
          `Luật ${formatSingleRule(p, grammar)}: độ dài vế phải bằng ${p.rhs.length} (CNF chỉ cho phép độ dài 1 hoặc 2).`
        );
      }
    }

    return {
      isCNF: violations.length === 0,
      violations
    };
  }

  // ---------------------------------------------------------------------------
  // 7. Hàm tổng hợp chuyển đổi từng bước convertToCNF
  // ---------------------------------------------------------------------------

  function convertToCNF(inputOrGrammar, options = {}) {
    const initialRaw =
      typeof inputOrGrammar === 'string'
        ? parseGrammar(inputOrGrammar)
        : cloneGrammar(inputOrGrammar);

    const initial = cloneGrammar(initialRaw);
    const orderMode = options && options.orderMode === 'slide_order' ? 'slide_order' : 'standard';

    const usedSymbols = new Set([...initial.variables, ...initial.terminals]);
    const helperMap = {
      s0: null,
      termWrappers: {},
      binHelpers: {}
    };

    // Lưu chứng nhân rỗng từ văn phạm gốc G0 để khôi phục chính xác nút con ε trong cây cú pháp gốc
    const initialNullInfo = computeNullableInfo(initial);

    const steps = [];
    let current = cloneGrammar(initial);

    const pushStep = (spec) => {
      steps.push({
        index: steps.length,
        key: spec.key,
        badge: spec.badge,
        title: spec.title,
        theoryRef: spec.theoryRef,
        summary: spec.summary,
        grammar: cloneGrammar(spec.grammar),
        beforeRules: spec.beforeRules,
        afterRules: formatRuleList(spec.grammar),
        meta: spec.meta
      });
    };

    // Bước 0: Nạp & Phân loại CFG
    const initRules = formatRuleList(current);
    pushStep({
      key: 'init',
      badge: '⓪ Nạp CFG',
      title: 'Bước 0 — Nạp & Phân loại CFG',
      theoryRef: 'Định nghĩa CFG G = (V, T, P, S) — Chương V (Slide 4)',
      summary: `Nạp văn phạm ${current.chomskyType} gồm |V| = ${current.variables.length} biến, |T| = ${current.terminals.length} ký hiệu kết thúc, |P| = ${current.productions.length} luật sinh (bắt đầu từ ${formatSymbol(current.start)}).`,
      grammar: current,
      beforeRules: initRules,
      meta: emptyMeta()
    });

    if (orderMode === 'standard') {
      // Bước 1: Bọc S0 -> S
      {
        const before = formatRuleList(current);
        const res = runWrapStartStep(current, usedSymbols);
        current = res.grammar;
        helperMap.s0 = res.s0;
        pushStep({
          key: 'start',
          badge: '① Bọc S₀',
          title: 'Bước 1 — Bọc ký hiệu bắt đầu S0 -> S',
          theoryRef: 'Bảo toàn ε ∈ L(G) khi S nằm ở vế phải — Chương V',
          summary: res.summary,
          grammar: current,
          beforeRules: before,
          meta: res.meta
        });
      }

      // Bước 2: Loại bỏ luật sinh ε
      {
        const before = formatRuleList(current);
        const res = runEliminateEpsilonStep(current);
        current = res.grammar;
        pushStep({
          key: 'epsilon',
          badge: '② Khử ε',
          title: 'Bước 2 — Loại bỏ luật sinh ε',
          theoryRef: 'Định lý 5.3 — Loại bỏ luật sinh A → ε (Slide 16–17)',
          summary: res.summary,
          grammar: current,
          beforeRules: before,
          meta: res.meta
        });
      }

      // Bước 3: Loại bỏ luật sinh đơn vị
      {
        const before = formatRuleList(current);
        const res = runEliminateUnitStep(current);
        current = res.grammar;
        pushStep({
          key: 'unit',
          badge: '③ Khử đơn vị',
          title: 'Bước 3 — Loại bỏ luật sinh đơn vị A -> B',
          theoryRef: 'Định lý 5.4 — Bao đóng đơn vị Δ_A (Slide 18–19)',
          summary: res.summary,
          grammar: current,
          beforeRules: before,
          meta: res.meta
        });
      }

      // Bước 4: Loại bỏ ký hiệu vô ích (Bổ đề 1 -> Bổ đề 2)
      {
        const before = formatRuleList(current);
        const res = runEliminateUselessStep(current, false);
        current = res.grammar;
        pushStep({
          key: 'useless',
          badge: '④ Lọc vô ích',
          title: 'Bước 4 — Loại bỏ ký hiệu vô ích (Bổ đề 1 → Bổ đề 2)',
          theoryRef: 'Định lý 5.2 — Bổ đề 1 (Sinh T*) & Bổ đề 2 (Dẫn xuất từ S) (Slide 12–15)',
          summary: res.summary,
          grammar: current,
          beforeRules: before,
          meta: res.meta
        });
      }

      // Bước 5: Cô lập ký hiệu kết thúc
      {
        const before = formatRuleList(current);
        const res = runIsolateTerminalsStep(current, usedSymbols, helperMap.termWrappers);
        current = res.grammar;
        pushStep({
          key: 'term',
          badge: '⑤ Cô lập T',
          title: 'Bước 5 — Cô lập ký hiệu kết thúc trong luật dài ≥ 2',
          theoryRef: 'Định lý 5.5a — Thay ký hiệu kết thúc bằng biến C_a (Slide 20–21)',
          summary: res.summary,
          grammar: current,
          beforeRules: before,
          meta: res.meta
        });
      }

      // Bước 6: Tách nhị phân luật dài >= 3
      {
        const before = formatRuleList(current);
        const res = runBinarizeStep(current, usedSymbols, helperMap.binHelpers);
        current = res.grammar;
        pushStep({
          key: 'bin',
          badge: '⑥ Nhị phân CNF',
          title: 'Bước 6 — Tách nhị phân luật dài ≥ 3 biến',
          theoryRef: 'Định lý 5.5b — Đưa về chuẩn A → BC, A → a (Slide 20, 22)',
          summary: res.summary,
          grammar: current,
          beforeRules: before,
          meta: res.meta
        });
      }
    } else {
      // --- Thứ tự theo trình bày Slide Chương V: Lọc vô ích sơ bộ -> Bọc S0 -> Khử ε -> Khử đơn vị -> Hậu kiểm vô ích -> Cô lập T -> Nhị phân ---
      // Bước 1: Lọc vô ích sơ bộ
      {
        const before = formatRuleList(current);
        const res = runEliminateUselessStep(current, false);
        current = res.grammar;
        pushStep({
          key: 'useless',
          badge: '① Lọc vô ích',
          title: 'Bước 1 — Giản lược ký hiệu vô ích sơ bộ (Bổ đề 1 → Bổ đề 2)',
          theoryRef: 'Định lý 5.2 — Bổ đề 1 & Bổ đề 2 (Slide 12–15)',
          summary: res.summary,
          grammar: current,
          beforeRules: before,
          meta: res.meta
        });
      }

      // Bước 2: Bọc S0 -> S
      {
        const before = formatRuleList(current);
        const res = runWrapStartStep(current, usedSymbols);
        current = res.grammar;
        helperMap.s0 = res.s0;
        pushStep({
          key: 'start',
          badge: '② Bọc S₀',
          title: 'Bước 2 — Bọc ký hiệu bắt đầu S0 -> S',
          theoryRef: 'Bảo toàn ε ∈ L(G) khi S nằm ở vế phải — Chương V',
          summary: res.summary,
          grammar: current,
          beforeRules: before,
          meta: res.meta
        });
      }

      // Bước 3: Loại bỏ luật sinh ε
      {
        const before = formatRuleList(current);
        const res = runEliminateEpsilonStep(current);
        current = res.grammar;
        pushStep({
          key: 'epsilon',
          badge: '③ Khử ε',
          title: 'Bước 3 — Loại bỏ luật sinh ε',
          theoryRef: 'Định lý 5.3 — Loại bỏ luật sinh A → ε (Slide 16–17)',
          summary: res.summary,
          grammar: current,
          beforeRules: before,
          meta: res.meta
        });
      }

      // Bước 4: Loại bỏ luật sinh đơn vị
      {
        const before = formatRuleList(current);
        const res = runEliminateUnitStep(current);
        current = res.grammar;
        pushStep({
          key: 'unit',
          badge: '④ Khử đơn vị',
          title: 'Bước 4 — Loại bỏ luật sinh đơn vị A -> B',
          theoryRef: 'Định lý 5.4 — Bao đóng đơn vị Δ_A (Slide 18–19)',
          summary: res.summary,
          grammar: current,
          beforeRules: before,
          meta: res.meta
        });
      }

      // Bước 5: Hậu kiểm ký hiệu vô ích phát sinh sau khử ε và khử đơn vị
      {
        const before = formatRuleList(current);
        const res = runEliminateUselessStep(current, true);
        current = res.grammar;
        pushStep({
          key: 'useless',
          badge: '⑤ Hậu kiểm vô ích',
          title: 'Bước 5 — Hậu kiểm ký hiệu vô ích (sau khử ε & đơn vị)',
          theoryRef: 'Định lý 5.2 — Dọn sạch biến cô lập sau biến đổi',
          summary: res.summary,
          grammar: current,
          beforeRules: before,
          meta: res.meta
        });
      }

      // Bước 6: Cô lập ký hiệu kết thúc
      {
        const before = formatRuleList(current);
        const res = runIsolateTerminalsStep(current, usedSymbols, helperMap.termWrappers);
        current = res.grammar;
        pushStep({
          key: 'term',
          badge: '⑥ Cô lập T',
          title: 'Bước 6 — Cô lập ký hiệu kết thúc trong luật dài ≥ 2',
          theoryRef: 'Định lý 5.5a — Thay ký hiệu kết thúc bằng biến C_a (Slide 20–21)',
          summary: res.summary,
          grammar: current,
          beforeRules: before,
          meta: res.meta
        });
      }

      // Bước 7: Tách nhị phân
      {
        const before = formatRuleList(current);
        const res = runBinarizeStep(current, usedSymbols, helperMap.binHelpers);
        current = res.grammar;
        pushStep({
          key: 'bin',
          badge: '⑦ Nhị phân CNF',
          title: 'Bước 7 — Tách nhị phân luật dài ≥ 3 biến',
          theoryRef: 'Định lý 5.5b — Đưa về chuẩn A → BC, A → a (Slide 20, 22)',
          summary: res.summary,
          grammar: current,
          beforeRules: before,
          meta: res.meta
        });
      }
    }

    // Dọn helperMap cho các biến phụ thực sự còn tồn tại trong final.variables
    const finalVarSet = new Set(current.variables);
    if (helperMap.s0 && !finalVarSet.has(helperMap.s0)) {
      helperMap.s0 = null;
    }
    for (const t of Object.keys(helperMap.termWrappers)) {
      if (!finalVarSet.has(helperMap.termWrappers[t])) {
        delete helperMap.termWrappers[t];
      }
    }
    for (const d of Object.keys(helperMap.binHelpers)) {
      if (!finalVarSet.has(d)) {
        delete helperMap.binHelpers[d];
      }
    }

    const cnfCheck = validateCNF(current);

    const result = {
      initial,
      final: cloneGrammar(current),
      orderMode,
      isCNF: cnfCheck.isCNF,
      violations: cnfCheck.violations,
      helperMap,
      steps
    };

    // Đính kèm chứng nhân rỗng không tuần tự hóa ồn ào để parseWithCYK dùng nội bộ nếu có
    Object.defineProperty(result, '_nullWitness', {
      value: initialNullInfo.nullWitness,
      enumerable: false,
      configurable: true
    });

    return result;
  }

  // ---------------------------------------------------------------------------
  // 8. Bộ tách từ thông minh & Giải thuật CYK + Khôi phục cây cú pháp gốc G
  // ---------------------------------------------------------------------------

  function isWordChar(ch) {
    return /[\p{L}\p{N}_]/u.test(ch);
  }

  function tokenizeInputForGrammar(initial, rawInput) {
    const str = rawInput === null || rawInput === undefined ? '' : String(rawInput).trim();
    const terminals = (initial && initial.terminals) || [];
    const termSet = new Set(terminals);

    // Xử lý chuỗi rỗng ("" hoặc nhập trực tiếp "ε" khi "ε" không phải terminal thông thường)
    if (str === '' || (str === EPSILON && !termSet.has(EPSILON))) {
      return { tokens: [], unknownTokens: [] };
    }

    const hasMultiCharTerm = terminals.some((t) => [...t].length > 1);
    const useGreedy = Boolean(initial && initial.wordMode) || hasMultiCharTerm;

    if (!useGreedy) {
      // Chế độ compact đơn ký tự: tách khoảng trắng nếu mỗi cụm 1 ký tự, hoặc tách từng code point bỏ khoảng trắng
      const tokens = [];
      const unknownTokens = [];
      if (/\s/.test(str)) {
        const parts = str.split(/\s+/).filter(Boolean);
        for (const part of parts) {
          const chars = [...part];
          if (chars.length === 1) {
            tokens.push(chars[0]);
            if (!termSet.has(chars[0])) unknownTokens.push(chars[0]);
          } else {
            for (const ch of chars) {
              tokens.push(ch);
              if (!termSet.has(ch)) unknownTokens.push(ch);
            }
          }
        }
      } else {
        for (const ch of [...str]) {
          tokens.push(ch);
          if (!termSet.has(ch)) unknownTokens.push(ch);
        }
      }
      return { tokens, unknownTokens };
    }

    // Greedy longest-match trên initial.terminals bỏ qua khoảng trắng
    const sortedTerms = [...terminals].sort((a, b) => b.length - a.length);
    const tokens = [];
    const unknownTokens = [];
    let i = 0;
    const n = str.length;

    while (i < n) {
      while (i < n && /\s/.test(str[i])) i++;
      if (i >= n) break;

      let matched = null;
      for (const t of sortedTerms) {
        if (!t) continue;
        if (str.startsWith(t, i)) {
          const endPos = i + t.length;
          // Trong wordMode, tránh tách một nửa từ ghép (ví dụ "lửa_đen" khi chỉ có terminal "lửa")
          if (
            initial &&
            initial.wordMode &&
            endPos < n &&
            isWordChar(t[t.length - 1]) &&
            isWordChar(str[endPos])
          ) {
            const rest = str.slice(endPos);
            const restStartsKnown = sortedTerms.some((t2) => t2 && rest.startsWith(t2));
            if (!restStartsKnown) {
              continue;
            }
          }
          matched = t;
          break;
        }
      }

      if (matched !== null) {
        tokens.push(matched);
        i += matched.length;
      } else {
        // Gom cụm ký tự chưa nhận diện được cho tới khoảng trắng hoặc ký hiệu phân tách đã biết
        let bad = '';
        if (isWordChar(str[i])) {
          while (i < n && isWordChar(str[i])) {
            bad += str[i];
            i++;
          }
        } else {
          while (
            i < n &&
            !/\s/.test(str[i]) &&
            !sortedTerms.some((t) => t && str.startsWith(t, i))
          ) {
            bad += str[i];
            i++;
            if (bad.length >= 1 && i < n && isWordChar(str[i])) break;
          }
          if (!bad && i < n) {
            bad = String.fromCodePoint(str.codePointAt(i));
            i += bad.length;
          }
        }
        tokens.push(bad);
        unknownTokens.push(bad);
      }
    }

    return { tokens, unknownTokens };
  }

  function makeEpsLeafNode() {
    return {
      symbol: EPSILON,
      children: [],
      span: null,
      isHelper: false,
      isTerminal: false,
      isEpsilon: true
    };
  }

  function buildNullableSubtree(varName, nullWitness, visiting = new Set()) {
    if (!nullWitness || !nullWitness.has(varName) || visiting.has(varName)) {
      return {
        symbol: varName,
        children: [makeEpsLeafNode()],
        span: null,
        isHelper: false,
        isTerminal: false,
        isEpsilon: false
      };
    }

    const witness = nullWitness.get(varName);
    if (!witness.rhs || witness.rhs.length === 0 || (witness.rhs.length === 1 && witness.rhs[0] === EPSILON)) {
      return {
        symbol: varName,
        children: [makeEpsLeafNode()],
        span: null,
        isHelper: false,
        isTerminal: false,
        isEpsilon: false
      };
    }

    const nextVisiting = new Set(visiting);
    nextVisiting.add(varName);
    return {
      symbol: varName,
      children: witness.rhs.map((sym) =>
        sym === EPSILON ? makeEpsLeafNode() : buildNullableSubtree(sym, nullWitness, nextVisiting)
      ),
      span: null,
      isHelper: false,
      isTerminal: false,
      isEpsilon: false
    };
  }

  function serializeTree(node) {
    if (!node) return '';
    if (!node.children || node.children.length === 0) {
      if (node.isEpsilon) return `ε`;
      if (node.isTerminal) return `T(${ JSON.stringify(node.symbol) })`;
      return `L(${ JSON.stringify(node.symbol) })`;
    }
    return `N(${JSON.stringify(node.symbol)}:[${node.children.map(serializeTree).join(',')}])`;
  }

  function computeSpanFromChildren(children) {
    let minStart = Infinity;
    let maxEnd = -Infinity;
    for (const c of children) {
      if (c && Array.isArray(c.span)) {
        if (c.span[0] < minStart) minStart = c.span[0];
        if (c.span[1] > maxEnd) maxEnd = c.span[1];
      }
    }
    if (minStart === Infinity) return null;
    return [minStart, maxEnd];
  }

  function reconstructOriginalTree(cnfTree, convResult, prodLookup, nullWitness) {
    const { initial, helperMap } = convResult;
    const s0Var = helperMap && helperMap.s0 ? helperMap.s0 : null;
    const binHelperSet = new Set(Object.keys((helperMap && helperMap.binHelpers) || {}));
    const wrapperToTerm = new Map();
    if (helperMap && helperMap.termWrappers) {
      for (const [term, cVar] of Object.entries(helperMap.termWrappers)) {
        wrapperToTerm.set(cVar, term);
      }
    }

    const isBinHelperNode = (node) =>
      Boolean(node && (binHelperSet.has(node.symbol) || /^D\d+$/.test(node.symbol)) && node.isHelper);
    const isTermWrapperNode = (node) =>
      Boolean(node && (wrapperToTerm.has(node.symbol) || (/^C_/.test(node.symbol) && node.isHelper)));

    // Gom phẳng chuỗi nút nhị phân phụ D1 -> X2 D2 -> ... thành danh sách con phẳng
    const flattenKeptChildren = (children) => {
      const flat = [];
      for (const ch of children) {
        if (isBinHelperNode(ch)) {
          flat.push(...flattenKeptChildren(ch.children || []));
        } else {
          flat.push(ch);
        }
      }
      return flat;
    };

    const applyFrame = (frame, activeChildren) => {
      const origRhs = frame.origRhs || [];
      if (origRhs.length === 0 || (origRhs.length === 1 && origRhs[0] === EPSILON)) {
        return {
          symbol: frame.origLhs,
          children: [makeEpsLeafNode()],
          span: null,
          isHelper: false,
          isTerminal: false,
          isEpsilon: false
        };
      }

      const keptMap = new Map();
      const keptIndices = frame.keptIndices || [];
      for (let k = 0; k < keptIndices.length; k++) {
        keptMap.set(keptIndices[k], activeChildren[k]);
      }

      const fullChildren = [];
      for (let idx = 0; idx < origRhs.length; idx++) {
        if (keptMap.has(idx) && keptMap.get(idx)) {
          fullChildren.push(keptMap.get(idx));
        } else {
          // Biến khả rỗng đã bị lược bỏ ở bước khử ε -> gắn cây con chứng nhân ε!
          fullChildren.push(buildNullableSubtree(origRhs[idx], nullWitness));
        }
      }

      return {
        symbol: frame.origLhs,
        children: fullChildren,
        span: computeSpanFromChildren(fullChildren),
        isHelper: false,
        isTerminal: false,
        isEpsilon: false
      };
    };

    const convertNode = (node) => {
      if (!node) return null;
      if (node.isEpsilon) return makeEpsLeafNode();
      if (node.isTerminal) {
        return {
          symbol: node.symbol,
          children: [],
          span: node.span ? [...node.span] : null,
          isHelper: false,
          isTerminal: true,
          isEpsilon: false
        };
      }

      // Gỡ bọc biến phụ C_a -> a thành lá kết thúc a
      if (isTermWrapperNode(node)) {
        if (node.children && node.children.length === 1) {
          return convertNode(node.children[0]);
        }
        const term = wrapperToTerm.get(node.symbol) || node.symbol.slice(2);
        return {
          symbol: term,
          children: [],
          span: node.span ? [...node.span] : null,
          isHelper: false,
          isTerminal: true,
          isEpsilon: false
        };
      }

      // Trường hợp gốc S0 -> ε (hoặc S -> ε)
      if (node.children && node.children.length === 1 && node.children[0].isEpsilon) {
        return buildNullableSubtree(initial.start, nullWitness);
      }

      const immediateRhs = (node.children || []).map((c) => c.symbol);
      const prodKey = `${node.symbol}\0${immediateRhs.join('\0')}`;
      const prod = prodLookup.get(prodKey);

      const flatRawChildren = flattenKeptChildren(node.children || []);
      const convertedKeptChildren = flatRawChildren.map((ch) => convertNode(ch));

      if (!prod || !prod.prov) {
        return {
          symbol: node.symbol === s0Var ? initial.start : node.symbol,
          children: convertedKeptChildren,
          span: computeSpanFromChildren(convertedKeptChildren),
          isHelper: false,
          isTerminal: false,
          isEpsilon: false
        };
      }

      const prov = prod.prov;
      let built = applyFrame(
        {
          origLhs: prov.origLhs,
          origRhs: prov.origRhs,
          keptIndices: prov.keptIndices
        },
        convertedKeptChildren
      );

      const chainSteps = prov.chainSteps || [];
      for (let s = chainSteps.length - 1; s >= 0; s--) {
        const stepFrame = chainSteps[s];
        if (stepFrame.isS0Wrapper || (s0Var && stepFrame.origLhs === s0Var)) {
          continue; // Bỏ lớp vỏ S0 nhân tạo để gốc cây trả về đúng ký hiệu bắt đầu S của văn phạm G gốc
        }
        built = applyFrame(stepFrame, [built]);
      }

      if (s0Var && built.symbol === s0Var && built.children.length === 1) {
        return built.children[0];
      }

      return built;
    };

    return convertNode(cnfTree);
  }

  function parseWithCYK(convResultInput, rawInput) {
    const convResult =
      convResultInput && convResultInput.final && convResultInput.initial
        ? convResultInput
        : convertToCNF(convResultInput);

    const { initial, final, helperMap } = convResult;
    const nullWitness =
      convResult._nullWitness || computeNullableInfo(initial).nullWitness;

    const { tokens, unknownTokens } = tokenizeInputForGrammar(initial, rawInput);

    // Lập chỉ mục luật CNF để tra cứu O(1)
    const prodLookup = new Map();
    const termRules = new Map(); // terminal -> string[] of LHS variables
    const binRules = new Map(); // "B\0C" -> string[] of LHS variables
    let acceptsEpsilon = false;

    for (const p of final.productions) {
      const key = `${p.lhs}\0${p.rhs.join('\0')}`;
      if (!prodLookup.has(key)) prodLookup.set(key, p);

      if (p.rhs.length === 1) {
        const sym = p.rhs[0];
        if (sym === EPSILON && p.lhs === final.start) {
          acceptsEpsilon = true;
        } else {
          if (!termRules.has(sym)) termRules.set(sym, []);
          if (!termRules.get(sym).includes(p.lhs)) {
            termRules.get(sym).push(p.lhs);
          }
        }
      } else if (p.rhs.length === 2) {
        const pairKey = `${p.rhs[0]}\0${p.rhs[1]}`;
        if (!binRules.has(pairKey)) binRules.set(pairKey, []);
        if (!binRules.get(pairKey).includes(p.lhs)) {
          binRules.get(pairKey).push(p.lhs);
        }
      }
    }

    // Xử lý chuỗi rỗng n = 0
    if (tokens.length === 0) {
      if (!acceptsEpsilon || final.productions.length === 0) {
        return {
          tokens: [],
          unknownTokens: [],
          accepted: false,
          isAmbiguous: false,
          cnfTrees: [],
          originalTrees: [],
          table: []
        };
      }

      const cnfEpsTree = {
        symbol: final.start,
        children: [makeEpsLeafNode()],
        span: null,
        isHelper: isHelperVarName(final.start, helperMap),
        isTerminal: false,
        isEpsilon: false
      };
      const origEpsTree = buildNullableSubtree(initial.start, nullWitness);

      return {
        tokens: [],
        unknownTokens: [],
        accepted: true,
        isAmbiguous: false,
        cnfTrees: [cnfEpsTree],
        originalTrees: [origEpsTree],
        table: []
      };
    }

    const n = tokens.length;

    // Khởi tạo tháp CYK: table[r][i] với r = 0..n-1 (độ dài chuỗi con len = r + 1), i = 0..n-1-r
    const table = Array.from({ length: n }, (_, r) =>
      Array.from({ length: n - r }, () => [])
    );

    if (unknownTokens.length > 0 || final.productions.length === 0) {
      // Vẫn điền hàng đáy cho các token hợp lệ để người dùng quan sát tháp CYK trực quan nơi đứt gãy!
      for (let i = 0; i < n; i++) {
        const tok = tokens[i];
        const lhsVars = termRules.get(tok) || [];
        for (const A of lhsVars) {
          table[0][i].push({ symbol: A, terminal: tok });
        }
      }
      return {
        tokens,
        unknownTokens,
        accepted: false,
        isAmbiguous: false,
        cnfTrees: [],
        originalTrees: [],
        table
      };
    }

    // Hàng cơ sở r = 0 (độ dài 1): A -> a
    for (let i = 0; i < n; i++) {
      const tok = tokens[i];
      const lhsVars = termRules.get(tok) || [];
      for (const A of lhsVars) {
        table[0][i].push({ symbol: A, terminal: tok });
      }
    }

    // Quy hoạch động bottom-up cho độ dài len = 2 .. n (r = len - 1)
    for (let len = 2; len <= n; len++) {
      const r = len - 1;
      for (let i = 0; i <= n - len; i++) {
        const cell = table[r][i];
        const cellSeen = new Set();

        for (let k = 1; k < len; k++) {
          const leftCell = table[k - 1][i];
          const rightCell = table[len - k - 1][i + k];
          if (leftCell.length === 0 || rightCell.length === 0) continue;

          const leftSyms = [];
          const leftSeen = new Set();
          for (const e of leftCell) {
            if (!leftSeen.has(e.symbol)) {
              leftSeen.add(e.symbol);
              leftSyms.push(e.symbol);
            }
          }

          const rightSyms = [];
          const rightSeen = new Set();
          for (const e of rightCell) {
            if (!rightSeen.has(e.symbol)) {
              rightSeen.add(e.symbol);
              rightSyms.push(e.symbol);
            }
          }

          const splitIdx = i + k;
          for (const B of leftSyms) {
            for (const C of rightSyms) {
              const parents = binRules.get(`${B}\0${C}`);
              if (!parents) continue;
              for (const A of parents) {
                const entryKey = `${A}\0${B}\0${C}\0${splitIdx}`;
                if (!cellSeen.has(entryKey)) {
                  cellSeen.add(entryKey);
                  cell.push({
                    symbol: A,
                    left: B,
                    right: C,
                    split: splitIdx
                  });
                }
              }
            }
          }
        }
      }
    }

    const topCell = table[n - 1][0];
    const accepted = topCell.some((e) => e.symbol === final.start);

    if (!accepted) {
      return {
        tokens,
        unknownTokens,
        accepted: false,
        isAmbiguous: false,
        cnfTrees: [],
        originalTrees: [],
        table
      };
    }

    // Trích xuất tối đa MAX_TREES = 4 cây cú pháp nhị phân CNF phân biệt
    const MAX_TREES = 4;
    const memoTrees = new Map();

    const extractSubtrees = (r, i, sym) => {
      const memoKey = `${r}:${i}:${sym}`;
      if (memoTrees.has(memoKey)) return memoTrees.get(memoKey);

      const trees = [];
      const seenSig = new Set();
      const entries = table[r][i].filter((e) => e.symbol === sym);

      for (const entry of entries) {
        if (trees.length >= MAX_TREES) break;

        if (r === 0 && entry.terminal !== undefined) {
          const leaf = {
            symbol: entry.terminal,
            children: [],
            span: [i, i],
            isHelper: false,
            isTerminal: true,
            isEpsilon: false
          };
          const node = {
            symbol: sym,
            children: [leaf],
            span: [i, i],
            isHelper: isHelperVarName(sym, helperMap),
            isTerminal: false,
            isEpsilon: false
          };
          const sig = serializeTree(node);
          if (!seenSig.has(sig)) {
            seenSig.add(sig);
            trees.push(node);
          }
        } else if (entry.left !== undefined && entry.right !== undefined && entry.split !== undefined) {
          const k = entry.split - i;
          const len = r + 1;
          const leftTrees = extractSubtrees(k - 1, i, entry.left);
          const rightTrees = extractSubtrees(len - k - 1, entry.split, entry.right);

          for (const lt of leftTrees) {
            if (trees.length >= MAX_TREES) break;
            for (const rt of rightTrees) {
              if (trees.length >= MAX_TREES) break;
              const node = {
                symbol: sym,
                children: [lt, rt],
                span: [i, i + r],
                isHelper: isHelperVarName(sym, helperMap),
                isTerminal: false,
                isEpsilon: false
              };
              const sig = serializeTree(node);
              if (!seenSig.has(sig)) {
                seenSig.add(sig);
                trees.push(node);
              }
            }
          }
        }
      }

      memoTrees.set(memoKey, trees);
      return trees;
    };

    const cnfTrees = extractSubtrees(n - 1, 0, final.start).slice(0, MAX_TREES);

    const originalTrees = [];
    const origSeen = new Set();
    for (const ct of cnfTrees) {
      const ot = reconstructOriginalTree(ct, convResult, prodLookup, nullWitness);
      if (ot) {
        const sig = serializeTree(ot);
        if (!origSeen.has(sig)) {
          origSeen.add(sig);
          originalTrees.push(ot);
        }
      }
      if (originalTrees.length >= MAX_TREES) break;
    }

    const isAmbiguous = originalTrees.length > 1 || cnfTrees.length > 1;

    return {
      tokens,
      unknownTokens,
      accepted: true,
      isAmbiguous,
      cnfTrees,
      originalTrees,
      table
    };
  }

  // ---------------------------------------------------------------------------
  // 9. Xuất báo cáo học thuật LaTeX (.tex) & Markdown (.md)
  // ---------------------------------------------------------------------------

  function escapeLatexText(str) {
    return String(str)
      .replace(/\\/g, '\\textbackslash{}')
      .replace(/([#$%&_{}])/g, '\\$1')
      .replace(/\^/g, '\\textasciicircum{}')
      .replace(/~/g, '\\textasciitilde{}')
      .replace(/⊃/g, '$\\supset$');
  }

  function formatSymbolLatex(sym, varSet, wordMode) {
    if (sym === EPSILON) return '\\varepsilon';
    const s = String(sym);
    if (varSet && varSet.has(s)) {
      if (s.startsWith('C_') && s.length > 2) {
        return `C_{\\text{${escapeLatexText(s.slice(2))}}}`;
      }
      const mD = s.match(/^([A-Z]+)(\d+)$/);
      if (mD) {
        return `${mD[1]}_{${mD[2]}}`;
      }
      if (/^[A-Z]$/.test(s)) return s;
      return `\\text{${escapeLatexText(s)}}`;
    }
    if (s === '⊃') return '\\supset';
    if (wordMode || [...s].length > 1 || /[^a-zA-Z0-9]/.test(s)) {
      return `\\texttt{${escapeLatexText(s)}}`;
    }
    return escapeLatexText(s);
  }

  function formatGrammarLatexAlign(grammar) {
    if (!grammar || !grammar.productions || grammar.productions.length === 0) {
      return '\\text{Ngôn ngữ rỗng } L(G) = \\varnothing';
    }
    const varSet = new Set(grammar.variables || []);
    const wordMode = Boolean(grammar.wordMode);
    const grouped = new Map();
    for (const p of grammar.productions) {
      if (!grouped.has(p.lhs)) grouped.set(p.lhs, []);
      const rhsTex =
        p.rhs.length === 1 && p.rhs[0] === EPSILON
          ? '\\varepsilon'
          : p.rhs.map((sym) => formatSymbolLatex(sym, varSet, wordMode)).join('\\; ');
      grouped.get(p.lhs).push(rhsTex);
    }

    const lines = [];
    for (const [lhs, alts] of grouped.entries()) {
      const lhsTex = formatSymbolLatex(lhs, varSet, wordMode);
      lines.push(`  ${lhsTex} &\\rightarrow ${alts.join(' \\mid ')}`);
    }
    return `\\begin{align*}\n${lines.join(' \\\\\n')}\n\\end{align*}`;
  }

  function exportLatex(convResultInput) {
    const conv =
      convResultInput && convResultInput.steps
        ? convResultInput
        : convertToCNF(convResultInput);

    const { initial, final, orderMode, isCNF, steps } = conv;
    const initVarSet = new Set(initial.variables);
    const finalVarSet = new Set(final.variables);

    const out = [];
    out.push('% =====================================================================');
    out.push('% Báo cáo Chuyển đổi Văn phạm Phi ngữ cảnh (CFG) sang Dạng chuẩn Chomsky (CNF)');
    out.push('% Học phần: Tin học lý thuyết — Chương V (GV: Phạm Xuân Hiền) — Đề tài 8');
    out.push('% =====================================================================');
    out.push('\\documentclass[12pt,a4paper]{article}');
    out.push('\\usepackage[utf8]{inputenc}');
    out.push('\\usepackage[T5]{fontenc}');
    out.push('\\usepackage[vietnamese]{babel}');
    out.push('\\usepackage{amsmath,amssymb}');
    out.push('\\usepackage[margin=2cm]{geometry}');
    out.push('\\begin{document}');
    out.push('');
    out.push('\\section*{Biến đổi Văn phạm Phi ngữ cảnh về Dạng chuẩn Chomsky (CNF)}');
    out.push(
      `\\textbf{Chế độ thứ tự:} ${
        orderMode === 'slide_order' ? 'Theo trình tự Slide Chương V' : 'Chuẩn Quốc tế (START $\\to$ TERM $\\to$ BIN $\\to$ DEL $\\to$ UNIT)'
      } \\quad|\\quad \\textbf{Đạt chuẩn CNF:} ${isCNF ? 'Có ($\\checkmark$)' : 'Chưa đạt'}`
    );
    out.push('');
    out.push('\\subsection*{1. Văn phạm đầu vào $G = (V, T, P, S)$}');
    out.push(`\\begin{itemize}`);
    out.push(
      `  \\item $V = \\{ ${initial.variables.map((v) => formatSymbolLatex(v, initVarSet, initial.wordMode)).join(', ')} \\}$`
    );
    out.push(
      `  \\item $T = \\{ ${initial.terminals.map((t) => formatSymbolLatex(t, initVarSet, initial.wordMode)).join(', ')} \\}$`
    );
    out.push(`  \\item $S = ${formatSymbolLatex(initial.start, initVarSet, initial.wordMode)}$`);
    out.push('\\end{itemize}');
    out.push(formatGrammarLatexAlign(initial));
    out.push('');
    out.push('\\subsection*{2. Các bước biến đổi tương đương}');

    for (const step of steps) {
      if (step.key === 'init') continue;
      out.push(`\\subsubsection*{${escapeLatexText(step.title)}}`);
      out.push(`\\textit{Cơ sở lý thuyết:} ${escapeLatexText(step.theoryRef)}\\\\[4pt]`);
      out.push(`${escapeLatexText(step.summary)}`);
      out.push(formatGrammarLatexAlign(step.grammar));
      out.push('');
    }

    out.push('\\subsection*{3. Kết quả Dạng chuẩn Chomsky $G_{\\text{CNF}} = (V\', T\', P\', S\')$}');
    if (final.productions.length === 0) {
      out.push('Ngôn ngữ sinh bởi văn phạm là ngôn ngữ rỗng: $L(G) = \\varnothing$.');
    } else {
      out.push('\\begin{itemize}');
      out.push(
        `  \\item $V' = \\{ ${final.variables.map((v) => formatSymbolLatex(v, finalVarSet, final.wordMode)).join(', ')} \\}$`
      );
      out.push(
        `  \\item $T' = \\{ ${final.terminals.map((t) => formatSymbolLatex(t, finalVarSet, final.wordMode)).join(', ')} \\}$`
      );
      out.push(`  \\item $S' = ${formatSymbolLatex(final.start, finalVarSet, final.wordMode)}$`);
      out.push('\\end{itemize}');
      out.push(formatGrammarLatexAlign(final));
    }
    out.push('\\end{document}');

    return out.join('\n');
  }

  function exportMarkdown(convResultInput) {
    const conv =
      convResultInput && convResultInput.steps
        ? convResultInput
        : convertToCNF(convResultInput);

    const { initial, final, orderMode, isCNF, violations, steps } = conv;
    const md = [];

    md.push('# Báo cáo Chuyển đổi CFG sang Dạng chuẩn Chomsky (CNF) — Đề tài 8');
    md.push('');
    md.push('> **Học phần:** Tin học lý thuyết — Chương V (GV: Phạm Xuân Hiền)');
    md.push(`> **Phân loại:** \`${initial.chomskyType}\` · **Thứ tự biến đổi:** \`${orderMode}\` · **Trạng thái CNF:** ${isCNF ? '✅ Đạt chuẩn 100%' : '❌ Vi phạm'}`);
    md.push('');
    md.push('## 1. Văn phạm gốc $G = (V, T, P, S)$');
    md.push(`- **Ký hiệu bắt đầu ($S$):** \`${formatSymbol(initial.start)}\``);
    md.push(`- **Tập biến ($V$):** ${initial.variables.map((v) => `\`${formatSymbol(v)}\``).join(', ') || '∅'}`);
    md.push(`- **Tập kết thúc ($T$):** ${initial.terminals.map((t) => `\`${t}\``).join(', ') || '∅'}`);
    md.push('');
    md.push('```text');
    md.push(formatGrammar(initial));
    md.push('```');
    md.push('');
    md.push('## 2. Chi tiết từng bước phẫu thuật văn phạm');
    md.push('');

    for (const step of steps) {
      md.push(`### ${step.badge} — ${step.title}`);
      md.push(`- **Căn cứ lý thuyết:** ${step.theoryRef}`);
      md.push(`- **Tóm tắt:** ${step.summary}`);
      if (step.meta.nullable.length > 0) {
        md.push(`- **Tập Nullable:** \`{ ${step.meta.nullable.map(formatSymbol).join(', ')} }\``);
      }
      if (step.meta.unitPairs.length > 0) {
        md.push(
          `- **Các cặp đơn vị ($A \\Rightarrow^+ B$):** ${step.meta.unitPairs
            .map(([a, b]) => `\`(${formatSymbol(a)}, ${formatSymbol(b)})\``)
            .join(', ')}`
        );
      }
      if (step.key === 'useless') {
        md.push(`- **Bổ đề 1 (Generating):** \`{ ${step.meta.generating.map(formatSymbol).join(', ')} }\``);
        if (step.meta.deadVars.length > 0) {
          md.push(`- **Biến chết bị loại:** \`{ ${step.meta.deadVars.map(formatSymbol).join(', ')} }\``);
        }
        md.push(`- **Bổ đề 2 (Reachable):** \`{ ${step.meta.reachable.map(formatSymbol).join(', ')} }\``);
        if (step.meta.unreachableVars.length > 0) {
          md.push(`- **Biến không tới được bị loại:** \`{ ${step.meta.unreachableVars.map(formatSymbol).join(', ')} }\``);
        }
      }
      if (step.meta.newHelpers.length > 0) {
        md.push(`- **Biến phụ mới sinh:** ${step.meta.newHelpers.map((h) => `\`${formatSymbol(h)}\``).join(', ')}`);
      }
      md.push('');
      md.push('```text');
      md.push(formatGrammar(step.grammar));
      md.push('```');
      md.push('');
    }

    md.push('## 3. Kết luận chuẩn Chomsky (CNF)');
    if (isCNF) {
      md.push('- ✅ Mọi luật sinh đều thỏa dạng chuẩn Chomsky $A \\to BC$, $A \\to a$ (hoặc $S_0 \\to \\varepsilon$ khi $\\varepsilon \\in L(G)$).');
    } else {
      for (const v of violations) {
        md.push(`- ❌ ${v}`);
      }
    }

    return md.join('\n');
  }

  return {
    EPSILON,
    parseGrammar,
    convertToCNF,
    parseWithCYK,
    formatSymbol,
    formatGrammar,
    exportLatex,
    exportMarkdown
  };
});
