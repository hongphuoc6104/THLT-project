/**
 * Chomsky Valley — Main Game & Chapter 5 Lab Controller (js/app.js)
 * Đề tài 8 (Chương V — Tin học lý thuyết, GV Phạm Xuân Hiền):
 * "Đọc vào văn phạm phi ngữ cảnh CFG và chuyển về dạng chuẩn Chomsky (CNF)
 * từng bước: loại bỏ ký hiệu vô ích, luật sinh ε, luật sinh đơn vị + CYK."
 */
(function (root, factory) {
  const data = factory();
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = data;
  }
  if (root) {
    root.CNFApp = data;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  /* =========================================================================
   * 1. FIVE HANDCRAFTED TOPIC 8 GAME LEVELS (Mode: word)
   * ========================================================================= */
  const LEVEL_CONFIGS = {
    level_1: {
      id: 'level_1',
      pillLabel: 'Màn 1',
      title: 'Nhịp Cầu Đối Xứng',
      biome: 'Hẻm Núi Bình Minh',
      sampleValid: 'bước bắc_cầu bước',
      defaultInput: 'bước bắc_cầu bước',
      testInput: 'bước bắc_cầu bước',
      grammar: [
        '# Màn 1 — Nhịp Cầu Đối Xứng (Cô lập kết thúc & Tách nhị phân CNF)',
        'Mode: word',
        'Start: HànhTrình',
        '',
        'HànhTrình -> "bước" HànhTrình "bước" | "bắc_cầu"',
        'ĐáThừa -> "lướt"'
      ].join('\n'),
      quickTokens: ['bước', 'bắc_cầu', 'lướt'],
      samples: [
        { label: '✓ bước bắc_cầu bước', input: 'bước bắc_cầu bước' },
        { label: '✓ bắc_cầu', input: 'bắc_cầu' },
        { label: '✓ bước bước bắc_cầu bước bước', input: 'bước bước bắc_cầu bước bước' },
        { label: '✕ lướt (ĐáThừa vô ích)', input: 'lướt', invalid: true },
        { label: '✕ bước bắc_cầu', input: 'bước bắc_cầu', invalid: true }
      ]
    },

    level_2: {
      id: 'level_2',
      pillLabel: 'Màn 2 · ε',
      title: 'Ngọn Gió Ẩn ε',
      biome: 'Đồi Gió Ẩn ε',
      sampleValid: 'nhảy bước',
      defaultInput: 'nhảy bước',
      testInput: 'nhảy bước',
      grammar: [
        '# Màn 2 — Ngọn Gió Ẩn ε (Định lý 5.3: Loại bỏ luật sinh ε)',
        'Mode: word',
        'Start: HànhTrình',
        '',
        'HànhTrình -> ĐàGió "nhảy" TiếpĐất',
        'ĐàGió -> "lướt" | ε',
        'TiếpĐất -> "bước"'
      ].join('\n'),
      quickTokens: ['lướt', 'nhảy', 'bước'],
      samples: [
        { label: '✓ nhảy bước (ĐàGió = ε)', input: 'nhảy bước' },
        { label: '✓ lướt nhảy bước', input: 'lướt nhảy bước' },
        { label: '✕ lướt bước', input: 'lướt bước', invalid: true }
      ]
    },

    level_3: {
      id: 'level_3',
      pillLabel: 'Màn 3 · Đơn vị',
      title: 'Ròng Rọc Đơn Vị',
      biome: 'Tháp Ròng Rọc Đơn Vị',
      sampleValid: 'nhảy bắc_cầu',
      defaultInput: 'nhảy bắc_cầu',
      testInput: 'nhảy bắc_cầu',
      grammar: [
        '# Màn 3 — Ròng Rọc Đơn Vị (Định lý 5.4: Khử dây chuyền đơn vị Δ_A)',
        'Mode: word',
        'Start: HànhTrình',
        '',
        'HànhTrình -> NhịpĐơn',
        'NhịpĐơn -> KỹNăng',
        'KỹNăng -> "nhảy" "bắc_cầu" | "bước"'
      ].join('\n'),
      quickTokens: ['bước', 'nhảy', 'bắc_cầu'],
      samples: [
        { label: '✓ nhảy bắc_cầu', input: 'nhảy bắc_cầu' },
        { label: '✓ bước', input: 'bước' },
        { label: '✕ bắc_cầu nhảy', input: 'bắc_cầu nhảy', invalid: true }
      ]
    },

    level_4: {
      id: 'level_4',
      pillLabel: 'Màn 4 · Vô ích',
      title: 'Phế Tích Vô Ích',
      biome: 'Phế Tích Đá Vụn',
      sampleValid: 'bước bắc_cầu nhảy',
      defaultInput: 'bước bắc_cầu nhảy',
      testInput: 'bước bắc_cầu nhảy',
      grammar: [
        '# Màn 4 — Phế Tích Vô Ích (Định lý 5.2: Bổ đề 1 biến chết & Bổ đề 2 cô lập)',
        'Mode: word',
        'Start: HànhTrình',
        '',
        'HànhTrình -> "bước" "bắc_cầu" "nhảy"',
        'HốĐen -> "bước" HốĐen',
        'CầuGãy -> "lướt"'
      ].join('\n'),
      quickTokens: ['bước', 'bắc_cầu', 'nhảy', 'lướt'],
      samples: [
        { label: '✓ bước bắc_cầu nhảy', input: 'bước bắc_cầu nhảy' },
        { label: '✕ lướt (CầuGãy cô lập)', input: 'lướt', invalid: true },
        { label: '✕ bước bước (HốĐen vô tận)', input: 'bước bước', invalid: true }
      ]
    },

    level_5: {
      id: 'level_5',
      pillLabel: 'Màn 5 · Đa nghĩa',
      title: 'Đền Đa Nghĩa',
      biome: 'Đền Hai Tầng Đa Nghĩa',
      sampleValid: 'bắc_cầu nối nhảy nối bắc_cầu',
      defaultInput: 'bắc_cầu nối nhảy nối bắc_cầu',
      testInput: 'bắc_cầu nối nhảy nối bắc_cầu',
      grammar: [
        '# Màn 5 — Đền Đa Nghĩa (Một hành trình sinh 2 cây cú pháp CNF)',
        'Mode: word',
        'Start: HànhTrình',
        '',
        'HànhTrình -> HànhTrình "nối" HànhTrình | "bắc_cầu" | "nhảy"'
      ].join('\n'),
      quickTokens: ['bắc_cầu', 'nhảy', 'nối'],
      samples: [
        { label: '✓ bắc_cầu nối nhảy nối bắc_cầu (2 vòm)', input: 'bắc_cầu nối nhảy nối bắc_cầu' },
        { label: '✓ bắc_cầu nối nhảy', input: 'bắc_cầu nối nhảy' },
        { label: '✕ nối bắc_cầu', input: 'nối bắc_cầu', invalid: true }
      ]
    }
  };

  const WORLD_CONFIGS = LEVEL_CONFIGS;

  /* =========================================================================
   * 2. SEVENTEEN EXACT ACADEMIC LAB PRESETS (Chương V — GV Phạm Xuân Hiền)
   * ========================================================================= */
  const LAB_PRESETS = [
    {
      id: 'slide15_useless',
      title: '01 · Slide 15 — Định lý 5.2: Khử ký hiệu vô ích (Bổ đề 1 → Bổ đề 2)',
      note: 'Slide 15 Chương V: Phải chạy Bổ đề 1 (Generating) trước Bổ đề 2 (Reachable) để loại sạch cả B lẫn A.',
      defaultInput: 'a',
      testInput: 'a',
      grammar: [
        '# Slide 15 Chương V — Định lý 5.2 (GV Phạm Xuân Hiền)',
        'S -> AB | a',
        'A -> a'
      ].join('\n'),
      samples: [
        { label: '✓ w = "a"', input: 'a' },
        { label: '✕ w = "aa"', input: 'aa', invalid: true },
        { label: '✕ w = "ab"', input: 'ab', invalid: true }
      ]
    },
    {
      id: 'slide17_epsilon',
      title: '02 · Slide 17 — Định lý 5.3: Khử luật sinh ε (Tập Nullable)',
      note: 'Slide 17 Chương V: Nullable = {A, B, S}. Chuỗi rỗng ε thuộc L(G) nên giữ phép dẫn xuất ra ε ở gốc.',
      defaultInput: 'aab',
      testInput: 'aab',
      grammar: [
        '# Slide 17 Chương V — Định lý 5.3 (Loại bỏ luật sinh ε)',
        'S -> AB',
        'A -> aA | ε',
        'B -> bB | ε'
      ].join('\n'),
      samples: [
        { label: '✓ w = "aab"', input: 'aab' },
        { label: '✓ w = "a" (B=ε)', input: 'a' },
        { label: '✓ w = "ε" (Rỗng)', input: 'ε' },
        { label: '✕ w = "ba"', input: 'ba', invalid: true }
      ]
    },
    {
      id: 'slide19_unit',
      title: '03 · Slide 19 — Định lý 5.4: Khử luật sinh đơn vị (Biểu thức E, T, F)',
      note: 'Slide 19 Chương V: Văn phạm biểu thức không mơ hồ có dây chuyền đơn vị Δ_E = {E, T, F}, Δ_T = {T, F}.',
      defaultInput: '(a+a)*a',
      testInput: '(a+a)*a',
      grammar: [
        '# Slide 19 Chương V — Định lý 5.4 (Loại bỏ luật sinh đơn vị)',
        'E -> E + T | T',
        'T -> T * F | F',
        'F -> ( E ) | a'
      ].join('\n'),
      samples: [
        { label: '✓ (a+a)*a', input: '(a+a)*a' },
        { label: '✓ a+a*a (1 cây)', input: 'a+a*a' },
        { label: '✓ a', input: 'a' },
        { label: '✕ a+*a', input: 'a+*a', invalid: true }
      ]
    },
    {
      id: 'slide21_cnf',
      title: '04 · Slide 21–22 — Định lý 5.5: Chuyển văn phạm về chuẩn Chomsky (CNF)',
      note: 'Slide 21–22 Chương V: Khử đơn vị S->A, A->B rồi tạo biến phụ C_a, C_b và tách nhị phân ABA -> A D1.',
      defaultInput: 'aba',
      testInput: 'aba',
      grammar: [
        '# Slide 21-22 Chương V — Định lý 5.5 (Dạng chuẩn Chomsky)',
        'S -> A | ABA',
        'A -> aA | a | B',
        'B -> bB | b'
      ].join('\n'),
      samples: [
        { label: '✓ aba', input: 'aba' },
        { label: '✓ aabbaa', input: 'aabbaa' },
        { label: '✓ b', input: 'b' }
      ]
    },
    {
      id: 'slide24_cyk',
      title: '05 · Slide 24 & CYK — Văn phạm CNF mẫu & Tháp CYK ("baaba")',
      note: 'Văn phạm chuẩn CNF kinh điển minh họa giải thuật quy hoạch động CYK phân tích chuỗi w = "baaba".',
      defaultInput: 'baaba',
      testInput: 'baaba',
      grammar: [
        '# Văn phạm CNF chuẩn kiểm thử tháp quy hoạch động CYK',
        'S -> AB | BC',
        'A -> BA | a',
        'B -> CC | b',
        'C -> AB | a'
      ].join('\n'),
      samples: [
        { label: '✓ baaba (2 cây CYK)', input: 'baaba' },
        { label: '✓ ab', input: 'ab' },
        { label: '✕ bbb', input: 'bbb', invalid: true }
      ]
    },
    {
      id: 'bt_bai4',
      title: '06 · Bài tập Chương 5 · Bài 4 — Tìm CFG không chứa ký hiệu vô ích',
      note: 'Bài 4 (Tờ bài tập Chương 5): Biến B -> BC | AB bị kẹt đệ quy vô tận (không sinh được chuỗi kết thúc).',
      defaultInput: 'ba',
      testInput: 'ba',
      grammar: [
        '# Bài tập Chương 5 — Bài 4 (Ý 2)',
        'S -> AB | CA',
        'A -> a',
        'B -> BC | AB',
        'C -> aB | b'
      ].join('\n'),
      samples: [
        { label: '✓ ba', input: 'ba' },
        { label: '✕ ab', input: 'ab', invalid: true },
        { label: '✕ aab', input: 'aab', invalid: true }
      ]
    },
    {
      id: 'bt_bai5a',
      title: '07 · Bài tập Chương 5 · Bài 5a — Văn phạm có ε & Đa nghĩa (abab)',
      note: 'Bài 5a & Bài 3: Ngôn ngữ chuỗi cân bằng số lượng a và b. Chuỗi "abab" có 2 cây dẫn xuất khác nhau.',
      defaultInput: 'abab',
      testInput: 'abab',
      grammar: [
        '# Bài tập Chương 5 — Bài 5a',
        'S -> aSbS | bSaS | ε'
      ].join('\n'),
      samples: [
        { label: '✓ abab (2 cây)', input: 'abab' },
        { label: '✓ aabb', input: 'aabb' },
        { label: '✓ ε (Rỗng)', input: 'ε' },
        { label: '✕ aab', input: 'aab', invalid: true }
      ]
    },
    {
      id: 'bt_bai5b',
      title: '08 · Bài tập Chương 5 · Bài 5b — Khử vô ích (B chết, C thừa) & đơn vị',
      note: 'Bài 5b: B -> AB | Ba không dừng (loại bởi Bổ đề 1), C -> AS | b không tới được từ S (loại bởi Bổ đề 2).',
      defaultInput: 'bb',
      testInput: 'bb',
      grammar: [
        '# Bài tập Chương 5 — Bài 5b',
        'S -> A | B',
        'A -> aB | bS | b',
        'B -> AB | Ba',
        'C -> AS | b'
      ].join('\n'),
      samples: [
        { label: '✓ bb', input: 'bb' },
        { label: '✓ bbb', input: 'bbb' },
        { label: '✕ ab', input: 'ab', invalid: true }
      ]
    },
    {
      id: 'bt_bai5c',
      title: '09 · Bài tập Chương 5 · Bài 5c — Lan truyền Nullable trên S -> ABC',
      note: 'Bài 5c: A -> ε kéo theo C -> AA, B -> CC và S -> ABC đều thuộc Nullable qua nhiều vòng lặp.',
      defaultInput: 'ab',
      testInput: 'ab',
      grammar: [
        '# Bài tập Chương 5 — Bài 5c',
        'S -> ABC',
        'A -> BB | ε',
        'B -> CC | a',
        'C -> AA | b'
      ].join('\n'),
      samples: [
        { label: '✓ ab', input: 'ab' },
        { label: '✓ aab', input: 'aab' },
        { label: '✓ ε', input: 'ε' }
      ]
    },
    {
      id: 'bt_bai5d',
      title: '10 · Bài tập Chương 5 · Bài 5d — Chu trình đơn vị khép kín & biến chết E',
      note: 'Bài 5d: Chứa chu trình đơn vị S -> A -> C -> S và S -> B -> D -> S cùng biến E không có luật sinh.',
      defaultInput: 'a',
      testInput: 'a',
      grammar: [
        '# Bài tập Chương 5 — Bài 5d',
        'S -> A | B',
        'A -> C | D',
        'B -> D | E',
        'C -> S | a | ε',
        'D -> S | b'
      ].join('\n'),
      samples: [
        { label: '✓ a', input: 'a' },
        { label: '✓ b', input: 'b' },
        { label: '✓ ε', input: 'ε' },
        { label: '✕ ab', input: 'ab', invalid: true }
      ]
    },
    {
      id: 'bt_bai6a',
      title: '11 · Bài tập Chương 5 · Bài 6a — Chuyển CNF (bAA, aBB cân bằng)',
      note: 'Bài 6a: Chuyển đổi văn phạm sinh chuỗi cân bằng khác rỗng về dạng chuẩn Chomsky.',
      defaultInput: 'baab',
      testInput: 'baab',
      grammar: [
        '# Bài tập Chương 5 — Bài 6a',
        'S -> bA | aB',
        'A -> bAA | aS | a',
        'B -> aBB | bS | b'
      ].join('\n'),
      samples: [
        { label: '✓ baab', input: 'baab' },
        { label: '✓ abba', input: 'abba' },
        { label: '✕ aab', input: 'aab', invalid: true }
      ]
    },
    {
      id: 'bt_bai6b',
      title: '12 · Bài tập Chương 5 · Bài 6b — Chuyển CNF (Tách nhị phân BBB)',
      note: 'Bài 6b: Biến đổi luật dài A -> BBB và S -> aAB về chuẩn nhị phân A -> B C.',
      defaultInput: 'aab',
      testInput: 'aab',
      grammar: [
        '# Bài tập Chương 5 — Bài 6b',
        'S -> aAB | BA',
        'A -> BBB | a',
        'B -> AS | b'
      ].join('\n'),
      samples: [
        { label: '✓ aab', input: 'aab' },
        { label: '✓ ba', input: 'ba' },
        { label: '✓ bbbb', input: 'bbbb' }
      ]
    },
    {
      id: 'bt_bai6c',
      title: '13 · Bài tập Chương 5 · Bài 6c — Chuyển CNF (Luật dài bậc 5: adAda, bdSdb)',
      note: 'Bài 6c: Minh họa cô lập nhiều ký hiệu kết thúc a, b, c, d và tách chuỗi 5 ký hiệu liên tiếp.',
      defaultInput: 'adbdacadbda',
      testInput: 'adbdacadbda',
      grammar: [
        '# Bài tập Chương 5 — Bài 6c',
        'S -> adAda | aSa | aca',
        'A -> bAb | bdSdb'
      ].join('\n'),
      samples: [
        { label: '✓ adbdacadbda', input: 'adbdacadbda' },
        { label: '✓ aacaa', input: 'aacaa' },
        { label: '✓ aca', input: 'aca' }
      ]
    },
    {
      id: 'bt_bai6d',
      title: '14 · Bài tập Chương 5 · Bài 6d — Chuyển CNF (Ngôn ngữ 0^n 1^n)',
      note: 'Bài 6d: Văn phạm phi ngữ cảnh cơ bản L = { 0^n 1^n | n ≥ 1 } chuyển sang CNF.',
      defaultInput: '0011',
      testInput: '0011',
      grammar: [
        '# Bài tập Chương 5 — Bài 6d',
        'S -> 0S1 | 01'
      ].join('\n'),
      samples: [
        { label: '✓ 0011', input: '0011' },
        { label: '✓ 000111', input: '000111' },
        { label: '✕ 001', input: '001', invalid: true }
      ]
    },
    {
      id: 'bt_bai6e',
      title: '15 · Bài tập Chương 5 · Bài 6e — Logic mệnh đề # S | [ S ⊃ S ] | p | q',
      note: 'Bài 6e: Biểu thức logic mệnh đề chứa toán tử phủ định #, kéo theo ⊃ và cặp ngoặc vuông [ ].',
      defaultInput: '[ # p ⊃ q ]',
      testInput: '[ # p ⊃ q ]',
      grammar: [
        '# Bài tập Chương 5 — Bài 6e (Biểu thức Logic mệnh đề)',
        'S -> # S | [ S ⊃ S ] | p | q'
      ].join('\n'),
      samples: [
        { label: '✓ [ # p ⊃ q ]', input: '[ # p ⊃ q ]' },
        { label: '✓ # [ p ⊃ # q ]', input: '# [ p ⊃ # q ]' },
        { label: '✕ [ p ⊃ ]', input: '[ p ⊃ ]', invalid: true }
      ]
    },
    {
      id: 'slide9_ambig',
      title: '16 · Slide 9 — Văn phạm Toán học Mơ hồ (a+a*a sinh 2 cây cú pháp)',
      note: 'Slide 9 Chương V: Văn phạm E -> E+E | E*E không quy định độ ưu tiên làm "a+a*a" có 2 nghĩa.',
      defaultInput: 'a+a*a',
      testInput: 'a+a*a',
      grammar: [
        '# Slide 9 Chương V — Văn phạm mơ hồ (Ambiguous Grammar)',
        'E -> E + E | E * E | ( E ) | a'
      ].join('\n'),
      samples: [
        { label: '✓ a+a*a (2 cây)', input: 'a+a*a' },
        { label: '✓ a+a+a (2 cây)', input: 'a+a+a' },
        { label: '✓ (a+a)*a (1 cây)', input: '(a+a)*a' }
      ]
    },
    {
      id: 'vn_nlp',
      title: '17 · Tiếng Việt NLP — "An là sinh viên rất giỏi" (PhóTừ -> "rất" | ε)',
      note: 'Ứng dụng xử lý ngôn ngữ tự nhiên Tiếng Việt (Mode: word): khôi phục nút lá ε khi lược bỏ phó từ "rất".',
      defaultInput: 'An là sinh viên rất giỏi',
      testInput: 'An là sinh viên rất giỏi',
      grammar: [
        '# Văn phạm Cú pháp Câu Tiếng Việt (NLP Mode: word)',
        'Mode: word',
        'Start: Câu',
        '',
        'Câu -> ChủNgữ VịNgữ',
        'ChủNgữ -> "An" | "Bình"',
        'VịNgữ -> HệTừ CụmDanhTừ | TínhTừ',
        'HệTừ -> "là"',
        'CụmDanhTừ -> DanhTừ CụmTínhTừ | DanhTừ',
        'DanhTừ -> "sinh" "viên"',
        'CụmTínhTừ -> PhóTừ TínhTừ',
        'PhóTừ -> "rất" | "khá" | ε',
        'TínhTừ -> "giỏi" | "chăm"',
        'TừCổHỏng -> "hư_từ" TừCổHỏng'
      ].join('\n'),
      samples: [
        { label: '✓ An là sinh viên rất giỏi', input: 'An là sinh viên rất giỏi' },
        { label: '✓ An là sinh viên giỏi (PhóTừ=ε)', input: 'An là sinh viên giỏi' },
        { label: '✓ Bình giỏi', input: 'Bình giỏi' },
        { label: '✕ An sinh viên là', input: 'An sinh viên là', invalid: true }
      ]
    }
  ];

  /* =========================================================================
   * 3. INLINE SVG ART-DIRECTED ACTION ICONS (ZERO EMOJIS)
   * ========================================================================= */
  const ACTION_META = {
    bước: {
      label: 'Bước',
      accent: 'pine',
      svg: '<svg width="18" height="18" viewBox="0 0 20 20" fill="none" aria-hidden="true"><rect x="3" y="12.5" width="14" height="4" rx="1.5" stroke="currentColor" stroke-width="1.7"/><path d="M7 8L10 5L13 8M10 5V10.5" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>'
    },
    nhảy: {
      label: 'Nhảy',
      accent: 'terracotta',
      svg: '<svg width="18" height="18" viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M3 15C5.2 7.2 12.2 5.4 16.5 11.2" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><path d="M13.5 11.4H16.8V8.1" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/><path d="M2.5 16.5H7.5" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>'
    },
    bắc_cầu: {
      label: 'Bắc cầu',
      accent: 'cobalt',
      svg: '<svg width="18" height="18" viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M2.2 8.5H17.8" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><path d="M4 15.5V13C4 9.96 6.69 7.5 10 7.5C13.31 7.5 16 9.96 16 13V15.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>'
    },
    lướt: {
      label: 'Lướt',
      accent: 'ochre',
      svg: '<svg width="18" height="18" viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M2.5 8.5H13.2C14.7 8.5 15.8 7.4 15.8 6C15.8 4.7 14.8 3.7 13.5 3.7C12.4 3.7 11.5 4.4 11.3 5.4" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/><path d="M4 12.5H15.2C16.5 12.5 17.5 13.5 17.5 14.8C17.5 16 16.5 17 15.2 17" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>'
    },
    nối: {
      label: 'Nối',
      accent: 'cobalt',
      svg: '<svg width="18" height="18" viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M7.5 12.5L12.5 7.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><path d="M6.2 14.2C4.7 12.7 4.7 10.3 6.2 8.8L8 7" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><path d="M13.8 5.8C15.3 7.3 15.3 9.7 13.8 11.2L12 13" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>'
    }
  };

  const DEFAULT_TOKEN_SVG =
    '<svg width="16" height="16" viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M10 3L17 10L10 17L3 10L10 3Z" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/></svg>';

  const PLAY_SVG =
    '<svg class="play-ico" width="11" height="11" viewBox="0 0 12 12" fill="none" aria-hidden="true"><path d="M2.5 1.8L10 6L2.5 10.2V1.8Z" fill="currentColor"/></svg>';

  const PAUSE_SVG =
    '<svg class="play-ico" width="11" height="11" viewBox="0 0 12 12" fill="none" aria-hidden="true"><rect x="2.2" y="2" width="2.8" height="8" rx="0.8" fill="currentColor"/><rect x="7" y="2" width="2.8" height="8" rx="0.8" fill="currentColor"/></svg>';

  function getTokenDisplayInfo(tok) {
    const key = String(tok || '');
    if (ACTION_META[key]) return ACTION_META[key];
    const cleaned = key.replace(/_/g, ' ');
    const label = cleaned.length > 1
      ? cleaned.charAt(0).toUpperCase() + cleaned.slice(1)
      : cleaned;
    return {
      label,
      accent: 'pine',
      svg: DEFAULT_TOKEN_SVG
    };
  }

  /* =========================================================================
   * 4. BROWSER INITIALIZATION
   * ========================================================================= */
  if (typeof document !== 'undefined' && typeof window !== 'undefined') {
    const boot = () => initChomskyValleyApp();
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', boot);
    } else {
      boot();
    }
  }

  function initChomskyValleyApp() {
    const Engine = window.CNFEngine;
    const ReactorMod = window.CNFReactorCanvas;
    const WorldsMod = window.CNFWorlds2D;

    if (!Engine) {
      console.error('CNFEngine chưa được nạp.');
      return;
    }

    const state = {
      theme: document.documentElement.getAttribute('data-theme') || 'light',
      activeLevel: 'level_1',
      orderMode: 'standard',
      labDrawerOpen: false,
      labPresetIndex: 0,
      labSubTab: 'trees',
      exportTab: 'latex',
      levelGrammars: {
        level_1: LEVEL_CONFIGS.level_1.grammar,
        level_2: LEVEL_CONFIGS.level_2.grammar,
        level_3: LEVEL_CONFIGS.level_3.grammar,
        level_4: LEVEL_CONFIGS.level_4.grammar,
        level_5: LEVEL_CONFIGS.level_5.grammar
      },
      activeTokens: [],
      currentGrammarText: LEVEL_CONFIGS.level_1.grammar,
      convResult: null,
      currentStepIdx: 0,
      autoPlayTimer: null,
      autoRunTimer: null,
      lastWorldParse: null,
      lastLabParse: null,
      selectedTreeIdx: 0,
      rulesPopoverOpen: false
    };

    const el = {
      levelNav: document.getElementById('levelNav'),
      btnOpenEditor: document.getElementById('btnOpenEditor'),
      btnOpenLabDrawer: document.getElementById('btnOpenLabDrawer'),
      btnTheme: document.getElementById('btnTheme'),

      stageDotsBar: document.getElementById('stageDotsBar'),
      btnStepPlay: document.getElementById('btnStepPlay'),
      btnStepPlayLabel: document.getElementById('btnStepPlayLabel'),
      btnResetBlueprint: document.getElementById('btnResetBlueprint'),
      stepShortLabel: document.getElementById('stepShortLabel'),
      cnfStatusBadge: document.getElementById('cnfStatusBadge'),
      reactorCanvas: document.getElementById('reactorCanvas'),
      reactorVarChip: document.getElementById('reactorVarChip'),

      rulesPopover: document.getElementById('rulesPopover'),
      spotStats: document.getElementById('spotStats'),
      btnOpenExportFromRules: document.getElementById('btnOpenExportFromRules'),
      btnCloseRulesPopover: document.getElementById('btnCloseRulesPopover'),
      coreRulesList: document.getElementById('coreRulesList'),
      helperRulesList: document.getElementById('helperRulesList'),
      stepDiffChips: document.getElementById('stepDiffChips'),
      btnToggleRulesPopover: document.getElementById('btnToggleRulesPopover'),
      rulesCountTag: document.getElementById('rulesCountTag'),

      world2dCanvas: document.getElementById('world2dCanvas'),
      viewportLevelTitle: document.getElementById('viewportLevelTitle'),
      ambigArchToggle: document.getElementById('ambigArchToggle'),
      sequenceTrack: document.getElementById('sequenceTrack'),
      dockVerdictBadge: document.getElementById('dockVerdictBadge'),
      btnTokenBackspace: document.getElementById('btnTokenBackspace'),
      btnTokenClear: document.getElementById('btnTokenClear'),
      btnHintSample: document.getElementById('btnHintSample'),
      actionCardsBar: document.getElementById('actionCardsBar'),
      btnLaunchJourney: document.getElementById('btnLaunchJourney'),

      labBackdrop: document.getElementById('labBackdrop'),
      labDrawer: document.getElementById('labDrawer'),
      orderModeGroup: document.getElementById('orderModeGroup'),
      btnOpenExport: document.getElementById('btnOpenExport'),
      btnCloseLabDrawer: document.getElementById('btnCloseLabDrawer'),
      labPresetSelect: document.getElementById('labPresetSelect'),
      labVerdictPill: document.getElementById('labVerdictPill'),
      labPresetNote: document.getElementById('labPresetNote'),
      labInput: document.getElementById('labInput'),
      btnRunLabCYK: document.getElementById('btnRunLabCYK'),
      labSampleChips: document.getElementById('labSampleChips'),
      labSubTabs: document.getElementById('labSubTabs'),
      treeSwitcherBar: document.getElementById('treeSwitcherBar'),
      labPanelTrees: document.getElementById('labPanelTrees'),
      labPanelCYK: document.getElementById('labPanelCYK'),
      labPanelSets: document.getElementById('labPanelSets'),
      origTreeSvg: document.getElementById('origTreeSvg'),
      cnfTreeSvg: document.getElementById('cnfTreeSvg'),
      origTreeMeta: document.getElementById('origTreeMeta'),
      cnfTreeMeta: document.getElementById('cnfTreeMeta'),
      cykPyramidWrap: document.getElementById('cykPyramidWrap'),
      setsInspectorWrap: document.getElementById('setsInspectorWrap'),

      grammarBackdrop: document.getElementById('grammarBackdrop'),
      grammarModal: document.getElementById('grammarModal'),
      grammarDropZone: document.getElementById('grammarDropZone'),
      btnCloseEditor: document.getElementById('btnCloseEditor'),
      btnCancelEditor: document.getElementById('btnCancelEditor'),
      btnApplyGrammar: document.getElementById('btnApplyGrammar'),
      btnOpenExportFromEditor: document.getElementById('btnOpenExportFromEditor'),
      grammarEditorTextarea: document.getElementById('grammarEditorTextarea'),
      editorTestInput: document.getElementById('editorTestInput'),
      grammarValidationMsg: document.getElementById('grammarValidationMsg'),
      grammarFileInput: document.getElementById('grammarFileInput'),
      btnPickTxtFile: document.getElementById('btnPickTxtFile'),

      exportBackdrop: document.getElementById('exportBackdrop'),
      exportModal: document.getElementById('exportModal'),
      btnCloseExport: document.getElementById('btnCloseExport'),
      exportTabs: document.getElementById('exportTabs'),
      exportCodeBox: document.getElementById('exportCodeBox'),
      exportFeedbackMsg: document.getElementById('exportFeedbackMsg'),
      btnCopyExport: document.getElementById('btnCopyExport'),
      btnDownloadExport: document.getElementById('btnDownloadExport')
    };

    const reactorCtrl = ReactorMod && ReactorMod.createReactorCanvas
      ? ReactorMod.createReactorCanvas(el.reactorCanvas, {
          onHoverVar: (varName) => showReactorVarInfo(varName, false),
          onSelectVar: (varName) => showReactorVarInfo(varName, true)
        })
      : null;

    const worldCtrl = WorldsMod && WorldsMod.createCNFWorld2D
      ? WorldsMod.createCNFWorld2D(el.world2dCanvas, {
          onTokenClick: (tok) => {
            if (tok && !state.labDrawerOpen) {
              appendTokenToSequence(tok);
            }
          }
        })
      : null;

    document.documentElement.setAttribute('data-theme', state.theme);
    reactorCtrl?.setTheme?.(state.theme);
    worldCtrl?.setTheme?.(state.theme);

    /* -----------------------------------------------------------------------
     * Formatting Helpers
     * ----------------------------------------------------------------------- */
    function escapeHtml(str) {
      return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
    }

    function fmtSym(sym) {
      if (Engine.formatSymbol) return Engine.formatSymbol(sym);
      return String(sym);
    }

    function isHelperSymbol(sym, helperMap) {
      if (!sym) return false;
      if (helperMap) {
        if (helperMap.s0 && sym === helperMap.s0) return false;
        if (helperMap.termWrappers && Object.values(helperMap.termWrappers).includes(sym)) {
          return true;
        }
        if (helperMap.binHelpers) {
          for (const arr of Object.values(helperMap.binHelpers)) {
            if (Array.isArray(arr) && arr.includes(sym)) return true;
          }
        }
      }
      return /^C_/.test(sym) || /^D\d+$/.test(sym);
    }

    function normalizeRawInput(raw) {
      const trimmed = String(raw || '').trim();
      if (trimmed === 'ε' || trimmed === 'epsilon') return '';
      return trimmed;
    }

    function joinTokensForGrammar(tokens) {
      if (!Array.isArray(tokens) || tokens.length === 0) return '';
      const isWord = state.convResult ? Boolean(state.convResult.initial.wordMode) : true;
      const hasMulti = tokens.some((t) => String(t).length > 1);
      return (isWord || hasMulti) ? tokens.join(' ') : tokens.join('');
    }

    function splitStringIntoTokens(rawStr) {
      const norm = normalizeRawInput(rawStr);
      if (!norm) return [];
      if (state.convResult) {
        const res = Engine.parseWithCYK(state.convResult, norm);
        if (Array.isArray(res.tokens) && res.tokens.length > 0 && (!res.unknownTokens || res.unknownTokens.length === 0)) {
          return res.tokens.slice();
        }
      }
      return norm.split(/\s+/).filter(Boolean);
    }

    function getConciseStepLabel(step, totalSteps) {
      if (!step) return '';
      const n = step.index;
      switch (step.key) {
        case 'init':
          return `Bước ${n}: Văn phạm CFG ban đầu`;
        case 'start':
          return `Bước ${n}: Bọc ký hiệu gốc S₀`;
        case 'epsilon':
          return `Bước ${n}: Loại bỏ luật sinh ε`;
        case 'unit':
          return `Bước ${n}: Loại luật sinh đơn vị`;
        case 'useless':
        case 'useless_pre':
        case 'useless_post':
          if (totalSteps > 7 && n <= 2) return `Bước ${n}: Lọc ký hiệu vô ích`;
          if (totalSteps > 7 && n > 2) return `Bước ${n}: Hậu kiểm ký hiệu vô ích`;
          return `Bước ${n}: Loại ký hiệu vô ích`;
        case 'term':
          return `Bước ${n}: Cô lập ký hiệu kết thúc`;
        case 'bin':
          return `Bước ${n}: Tách nhị phân chuẩn CNF`;
        default:
          return `Bước ${n}: Chuẩn hóa văn phạm CNF`;
      }
    }

    function showReactorVarInfo(varName, pinned) {
      if (!el.reactorVarChip) return;
      if (!varName || !state.convResult) {
        if (!pinned) el.reactorVarChip.classList.add('is-hidden');
        return;
      }
      const step = state.convResult.steps[state.currentStepIdx];
      if (!step || !step.grammar) return;
      const matching = (step.grammar.productions || []).filter((p) => p.lhs === varName);
      const rhsPreview = matching
        .slice(0, 3)
        .map((p) => (!p.rhs || p.rhs.length === 0 ? 'ε' : p.rhs.map(fmtSym).join(' ')))
        .join(' | ');
      const suffix = matching.length > 3 ? ` | +${matching.length - 3}` : '';
      el.reactorVarChip.textContent = matching.length
        ? `${fmtSym(varName)} → ${rhsPreview}${suffix}`
        : fmtSym(varName);
      el.reactorVarChip.classList.remove('is-hidden');
    }

    /* -----------------------------------------------------------------------
     * Blueprint Card (Left 34%): Stepper Dots, Auto-Normalize & Rules Popover
     * ----------------------------------------------------------------------- */
    function setPlayBtnVisual(playing) {
      if (!el.btnStepPlay) return;
      el.btnStepPlay.classList.toggle('is-playing', playing);
      el.btnStepPlay.innerHTML = `${playing ? PAUSE_SVG : PLAY_SVG}<span>${playing ? 'Đang chạy' : 'Chuẩn hóa'}</span>`;
    }

    function stopAutoPlay() {
      if (state.autoPlayTimer) {
        clearInterval(state.autoPlayTimer);
        state.autoPlayTimer = null;
      }
      setPlayBtnVisual(false);
    }

    function toggleRulesPopover(forceState) {
      state.rulesPopoverOpen = typeof forceState === 'boolean' ? forceState : !state.rulesPopoverOpen;
      el.rulesPopover?.classList.toggle('is-hidden', !state.rulesPopoverOpen);
      el.btnToggleRulesPopover?.setAttribute('aria-expanded', state.rulesPopoverOpen ? 'true' : 'false');
    }

    function loadAndConvertGrammar(grammarText, targetStep = 'last') {
      stopAutoPlay();
      state.currentGrammarText = grammarText;
      const conv = Engine.convertToCNF(grammarText, { orderMode: state.orderMode });
      state.convResult = conv;

      const lastIdx = Math.max(0, conv.steps.length - 1);
      const idx = targetStep === 'first'
        ? 0
        : (typeof targetStep === 'number' ? Math.min(lastIdx, Math.max(0, targetStep)) : lastIdx);

      renderStageDots();
      goToStep(idx, false);
    }

    function renderStageDots() {
      if (!el.stageDotsBar || !state.convResult) return;
      el.stageDotsBar.innerHTML = '';
      const total = state.convResult.steps.length;
      state.convResult.steps.forEach((step, idx) => {
        const dot = document.createElement('button');
        dot.type = 'button';
        dot.className = 'step-dot';
        dot.dataset.stepIndex = String(idx);
        dot.title = getConciseStepLabel(step, total);
        dot.setAttribute('aria-label', getConciseStepLabel(step, total));
        dot.textContent = String(idx);
        dot.addEventListener('click', () => {
          stopAutoPlay();
          goToStep(idx, true);
        });
        el.stageDotsBar.appendChild(dot);
      });
    }

    function goToStep(nextIdx, animateFromPrev = true) {
      if (!state.convResult || !state.convResult.steps.length) return;
      const steps = state.convResult.steps;
      const clamped = Math.max(0, Math.min(steps.length - 1, nextIdx));
      const prevStepObj = animateFromPrev && clamped > 0 ? steps[clamped - 1] : null;
      state.currentStepIdx = clamped;
      const step = steps[clamped];

      const dots = el.stageDotsBar ? el.stageDotsBar.querySelectorAll('.step-dot') : [];
      dots.forEach((d, i) => {
        d.classList.toggle('is-active', i === clamped);
        d.classList.toggle('is-done', i < clamped);
      });

      if (el.stepShortLabel) {
        el.stepShortLabel.textContent = getConciseStepLabel(step, steps.length);
      }

      if (el.cnfStatusBadge) {
        const atFinal = clamped === steps.length - 1 && state.convResult.isCNF;
        el.cnfStatusBadge.textContent = atFinal ? 'Chuẩn CNF ✓' : `Bước ${clamped}/${steps.length - 1}`;
        el.cnfStatusBadge.classList.toggle('is-stepping', !atFinal);
      }

      reactorCtrl?.setStep?.(step, prevStepObj);
      el.reactorVarChip?.classList.add('is-hidden');

      renderBlueprintFooterAndPopover(step);
    }

    function renderBlueprintFooterAndPopover(step) {
      if (!step) return;
      const g = step.grammar || { variables: [], terminals: [], productions: [] };
      const prods = g.productions || [];

      if (el.spotStats) {
        el.spotStats.textContent = `|V|=${(g.variables || []).length} · |T|=${(g.terminals || []).length} · |P|=${prods.length}`;
      }
      if (el.rulesCountTag) {
        el.rulesCountTag.textContent = String(prods.length);
      }

      // Slim Bottom Bar: strictly at most 3 compact rule chips!
      if (el.stepDiffChips) {
        el.stepDiffChips.innerHTML = '';
        const chips = [];

        if (step.index === 0) {
          chips.push({ cls: 'added', text: `Gốc ${fmtSym(g.start)}` });
          chips.push({ cls: '', text: `${(g.variables || []).length} biến · ${prods.length} luật` });
          if (prods[0]) {
            const r0 = !prods[0].rhs || prods[0].rhs.length === 0 ? 'ε' : prods[0].rhs.map(fmtSym).join(' ');
            chips.push({ cls: '', text: `${fmtSym(prods[0].lhs)} → ${r0}` });
          }
        } else {
          const before = Array.isArray(step.beforeRules) ? step.beforeRules : [];
          const after = Array.isArray(step.afterRules) ? step.afterRules : [];
          const beforeSet = new Set(before);
          const afterSet = new Set(after);

          const deadAndUnreach = [
            ...(step.meta?.deadVars || []),
            ...(step.meta?.unreachableVars || [])
          ];
          deadAndUnreach.forEach((v) => {
            chips.push({ cls: 'removed', text: `− ${fmtSym(v)}`, title: `Loại biến vô ích: ${fmtSym(v)}` });
          });

          const removedRules = before.filter((r) => !afterSet.has(r));
          const addedRules = after.filter((r) => !beforeSet.has(r));

          if (deadAndUnreach.length === 0) {
            removedRules.slice(0, 1).forEach((r) => {
              chips.push({ cls: 'removed', text: `− ${r}`, title: `Loại: ${r}` });
            });
          }

          addedRules.forEach((r) => {
            const isHelperRule = /^C(\[|_)|^D\d+/.test(r);
            chips.push({
              cls: isHelperRule ? 'helper' : 'added',
              text: `+ ${r}`,
              title: `Thêm: ${r}`
            });
          });

          if (chips.length === 0) {
            chips.push({ cls: '', text: 'Giữ nguyên ở bước này' });
          }
        }

        chips.slice(0, 3).forEach((c) => {
          const span = document.createElement('span');
          span.className = `diff-chip${c.cls ? ` ${c.cls}` : ''}`;
          span.textContent = c.text;
          if (c.title) span.title = c.title;
          el.stepDiffChips.appendChild(span);
        });
      }

      // Populate Rules Popover Lists
      const groupedCore = new Map();
      const groupedHelper = new Map();
      const helperMap = state.convResult ? state.convResult.helperMap : null;

      prods.forEach((p) => {
        const rhsText = !p.rhs || p.rhs.length === 0 ? (Engine.EPSILON || 'ε') : p.rhs.map(fmtSym).join(' ');
        const targetMap = isHelperSymbol(p.lhs, helperMap) ? groupedHelper : groupedCore;
        if (!targetMap.has(p.lhs)) targetMap.set(p.lhs, []);
        targetMap.get(p.lhs).push(rhsText);
      });

      if (el.coreRulesList) {
        el.coreRulesList.innerHTML = '';
        if (groupedCore.size === 0) {
          el.coreRulesList.innerHTML = '<div class="rule-line">∅</div>';
        } else {
          groupedCore.forEach((rhsList, lhs) => {
            const div = document.createElement('div');
            div.className = 'rule-line';
            div.textContent = `${fmtSym(lhs)} → ${rhsList.join(' | ')}`;
            el.coreRulesList.appendChild(div);
          });
        }
      }

      if (el.helperRulesList) {
        el.helperRulesList.innerHTML = '';
        if (groupedHelper.size === 0) {
          el.helperRulesList.innerHTML = '<div class="rule-line" style="opacity:0.65">Chưa tạo biến phụ</div>';
        } else {
          groupedHelper.forEach((rhsList, lhs) => {
            const div = document.createElement('div');
            div.className = 'rule-line helper';
            div.textContent = `${fmtSym(lhs)} → ${rhsList.join(' | ')}`;
            el.helperRulesList.appendChild(div);
          });
        }
      }
    }

    function startBlueprintAutoPlay() {
      if (!state.convResult || !state.convResult.steps.length) return;
      if (state.autoPlayTimer) {
        stopAutoPlay();
        return;
      }

      const total = state.convResult.steps.length;
      if (state.currentStepIdx >= total - 1) {
        goToStep(0, false);
      }

      setPlayBtnVisual(true);

      state.autoPlayTimer = setInterval(() => {
        if (!state.convResult) {
          stopAutoPlay();
          return;
        }
        const next = state.currentStepIdx + 1;
        if (next >= state.convResult.steps.length) {
          stopAutoPlay();
          const activeParse = state.labDrawerOpen ? state.lastLabParse : state.lastWorldParse;
          triggerReactorHighlight(activeParse, state.selectedTreeIdx);
          return;
        }
        goToStep(next, true);
      }, 950);
    }

    function triggerReactorHighlight(parseRes, treeIdx = 0) {
      if (!reactorCtrl || !parseRes || !parseRes.accepted) return;
      const step = state.convResult && state.convResult.steps[state.currentStepIdx];
      const useCnf = step && (step.key === 'bin' || step.key === 'term');
      const tree = useCnf
        ? (parseRes.cnfTrees[treeIdx] || parseRes.cnfTrees[0] || parseRes.originalTrees[0])
        : (parseRes.originalTrees[treeIdx] || parseRes.originalTrees[0] || parseRes.cnfTrees[0]);
      if (tree) {
        reactorCtrl.highlightDerivation?.(tree);
      }
    }

    /* -----------------------------------------------------------------------
     * Game Viewport (Right 66%): Tactile Action Cards, Sequence Track & CYK
     * ----------------------------------------------------------------------- */
    function renderActionCards() {
      if (!el.actionCardsBar) return;
      el.actionCardsBar.innerHTML = '';

      const cfg = LEVEL_CONFIGS[state.activeLevel];
      const orderedTokens = [];
      const seen = new Set();

      if (cfg && Array.isArray(cfg.quickTokens)) {
        const currentTerms = new Set(state.convResult?.initial?.terminals || []);
        cfg.quickTokens.forEach((t) => {
          if (currentTerms.size === 0 || currentTerms.has(t)) {
            seen.add(t);
            orderedTokens.push(t);
          }
        });
      }

      (state.convResult?.initial?.terminals || []).forEach((t) => {
        if (!seen.has(t)) {
          seen.add(t);
          orderedTokens.push(t);
        }
      });

      orderedTokens.slice(0, 6).forEach((tok) => {
        const info = getTokenDisplayInfo(tok);
        const card = document.createElement('button');
        card.type = 'button';
        card.className = 'action-card';
        card.dataset.token = tok;
        card.dataset.accent = info.accent;
        card.innerHTML = `<span class="action-card-icon">${info.svg}</span><span class="action-card-label">${escapeHtml(info.label)}</span>`;
        card.addEventListener('click', () => appendTokenToSequence(tok));
        el.actionCardsBar.appendChild(card);
      });
    }

    function renderSequenceTrackAndPreview() {
      if (el.sequenceTrack) {
        el.sequenceTrack.innerHTML = '';
        if (state.activeTokens.length === 0) {
          const empty = document.createElement('span');
          empty.className = 'seq-placeholder';
          empty.textContent = 'Chọn thẻ hành động bên dưới...';
          el.sequenceTrack.appendChild(empty);
        } else {
          state.activeTokens.forEach((tok, idx) => {
            const info = getTokenDisplayInfo(tok);
            const pill = document.createElement('button');
            pill.type = 'button';
            pill.className = 'seq-tile';
            pill.title = 'Nhấn để bỏ nhịp này';
            pill.textContent = info.label;
            pill.addEventListener('click', () => removeTokenAt(idx));
            el.sequenceTrack.appendChild(pill);
          });
        }
      }

      worldCtrl?.previewTokens?.(state.activeTokens.slice());
      refreshLiveDockBadge();
    }

    function refreshLiveDockBadge() {
      if (!el.dockVerdictBadge || !state.convResult) return;
      const raw = joinTokensForGrammar(state.activeTokens);
      const parseRes = Engine.parseWithCYK(state.convResult, normalizeRawInput(raw));
      el.dockVerdictBadge.classList.remove('ok', 'ambig', 'bad');

      if (state.activeTokens.length === 0 && !parseRes.accepted) {
        el.dockVerdictBadge.textContent = 'Chưa khớp';
        return;
      }

      if (parseRes.accepted) {
        el.dockVerdictBadge.classList.add('ok');
        el.dockVerdictBadge.textContent = 'Khớp CNF ✓';
      } else {
        el.dockVerdictBadge.textContent = 'Chưa khớp';
      }
    }

    function appendTokenToSequence(tok) {
      if (state.autoRunTimer) {
        clearTimeout(state.autoRunTimer);
        state.autoRunTimer = null;
      }
      state.activeTokens.push(tok);
      el.ambigArchToggle?.classList.add('is-hidden');
      renderSequenceTrackAndPreview();
    }

    function removeTokenAt(idx) {
      if (idx < 0 || idx >= state.activeTokens.length) return;
      state.activeTokens.splice(idx, 1);
      el.ambigArchToggle?.classList.add('is-hidden');
      renderSequenceTrackAndPreview();
    }

    function renderAmbiguityArchToggle(parseRes, rawInput) {
      if (!el.ambigArchToggle) return;
      const maxTrees = parseRes
        ? Math.max((parseRes.originalTrees || []).length, (parseRes.cnfTrees || []).length)
        : 0;

      if (!parseRes || !parseRes.accepted || (!parseRes.isAmbiguous && maxTrees < 2)) {
        el.ambigArchToggle.classList.add('is-hidden');
        return;
      }

      el.ambigArchToggle.innerHTML = '';
      const count = Math.min(Math.max(2, maxTrees), 3);
      for (let i = 0; i < count; i++) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `ambig-pill${i === state.selectedTreeIdx ? ' is-active' : ''}`;
        btn.dataset.tree = String(i);
        btn.textContent = `Vòm #${i + 1}`;
        btn.addEventListener('click', () => {
          state.selectedTreeIdx = i;
          el.ambigArchToggle.querySelectorAll('.ambig-pill').forEach((p, idx) => {
            p.classList.toggle('is-active', idx === i);
          });
          worldCtrl?.executeParseResult?.(parseRes, rawInput, i);
          triggerReactorHighlight(parseRes, i);
        });
        el.ambigArchToggle.appendChild(btn);
      }
      el.ambigArchToggle.classList.remove('is-hidden');
    }

    function executeJourney(treeIdx = 0) {
      if (!state.convResult) return;
      if (state.autoRunTimer) {
        clearTimeout(state.autoRunTimer);
        state.autoRunTimer = null;
      }

      const rawInput = joinTokensForGrammar(state.activeTokens);
      const parseRes = Engine.parseWithCYK(state.convResult, normalizeRawInput(rawInput));
      state.lastWorldParse = parseRes;
      state.selectedTreeIdx = treeIdx;

      if (el.dockVerdictBadge) {
        el.dockVerdictBadge.classList.remove('ok', 'ambig', 'bad');
        if (parseRes.accepted) {
          el.dockVerdictBadge.classList.add('ok');
          el.dockVerdictBadge.textContent = 'Khớp CNF ✓';
        } else {
          el.dockVerdictBadge.classList.add('bad');
          el.dockVerdictBadge.textContent = 'Chưa khớp';
        }
      }

      renderAmbiguityArchToggle(parseRes, rawInput);
      worldCtrl?.executeParseResult?.(parseRes, rawInput, treeIdx);
      triggerReactorHighlight(parseRes, treeIdx);
    }

    function switchLevel(levelId, autoPlaySample = true) {
      const cfg = LEVEL_CONFIGS[levelId];
      if (!cfg) return;

      if (state.autoRunTimer) {
        clearTimeout(state.autoRunTimer);
        state.autoRunTimer = null;
      }
      if (state.labDrawerOpen) {
        closeLabDrawer(false);
      }
      toggleRulesPopover(false);

      state.activeLevel = levelId;
      state.selectedTreeIdx = 0;

      const pills = el.levelNav ? el.levelNav.querySelectorAll('.level-pill') : [];
      pills.forEach((btn) => {
        const active = btn.dataset.level === levelId;
        btn.classList.toggle('is-active', active);
        btn.setAttribute('aria-selected', active ? 'true' : 'false');
      });

      if (el.viewportLevelTitle) {
        el.viewportLevelTitle.textContent = cfg.title;
      }
      el.ambigArchToggle?.classList.add('is-hidden');

      const setScene = worldCtrl?.setLevel || worldCtrl?.setWorld;
      if (setScene) setScene.call(worldCtrl, levelId);
      worldCtrl?.setPaused?.(false);
      worldCtrl?.resize?.();

      const grammarToLoad = state.levelGrammars[levelId] || cfg.grammar;
      loadAndConvertGrammar(grammarToLoad, 'last');
      reactorCtrl?.resize?.();

      state.activeTokens = splitStringIntoTokens(cfg.sampleValid);
      renderActionCards();
      renderSequenceTrackAndPreview();

      if (autoPlaySample) {
        state.autoRunTimer = setTimeout(() => {
          state.autoRunTimer = null;
          if (!state.labDrawerOpen && state.activeLevel === levelId) {
            executeJourney(0);
          }
        }, 400);
      }
    }

    /* -----------------------------------------------------------------------
     * Slide-Over Drawer: Giáo trình Chương V (17 Bài Mẫu)
     * ----------------------------------------------------------------------- */
    function populateLabSelect() {
      if (!el.labPresetSelect) return;
      el.labPresetSelect.innerHTML = '';
      LAB_PRESETS.forEach((p, idx) => {
        const opt = document.createElement('option');
        opt.value = String(idx);
        opt.textContent = p.title;
        el.labPresetSelect.appendChild(opt);
      });
    }

    function openLabDrawer() {
      if (!el.labDrawer) return;
      if (state.autoRunTimer) {
        clearTimeout(state.autoRunTimer);
        state.autoRunTimer = null;
      }
      state.labDrawerOpen = true;
      toggleRulesPopover(false);
      el.labBackdrop?.classList.remove('is-hidden');
      el.labDrawer.classList.remove('is-hidden');
      loadLabPreset(state.labPresetIndex);
    }

    function closeLabDrawer(restoreLevel = true) {
      state.labDrawerOpen = false;
      el.labBackdrop?.classList.add('is-hidden');
      el.labDrawer?.classList.add('is-hidden');
      if (restoreLevel) {
        const cfg = LEVEL_CONFIGS[state.activeLevel];
        const gText = state.levelGrammars[state.activeLevel] || (cfg && cfg.grammar) || '';
        if (gText) {
          loadAndConvertGrammar(gText, 'last');
          refreshLiveDockBadge();
        }
      }
    }

    function loadLabPreset(idx) {
      const clamped = Math.max(0, Math.min(LAB_PRESETS.length - 1, idx));
      state.labPresetIndex = clamped;
      const preset = LAB_PRESETS[clamped];

      if (el.labPresetSelect) el.labPresetSelect.value = String(clamped);
      if (el.labPresetNote) el.labPresetNote.textContent = preset.note;
      if (el.labInput) el.labInput.value = preset.defaultInput;

      if (el.labSampleChips) {
        el.labSampleChips.innerHTML = '';
        (preset.samples || []).forEach((s) => {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = `sample-chip${s.invalid ? ' invalid' : ''}`;
          btn.textContent = s.label;
          btn.addEventListener('click', () => {
            el.labInput.value = s.input;
            runLabCYK();
          });
          el.labSampleChips.appendChild(btn);
        });
      }

      loadAndConvertGrammar(preset.grammar, 'last');
      runLabCYK();
    }

    function runLabCYK() {
      if (!state.convResult) return;
      const raw = el.labInput ? el.labInput.value : '';
      const query = normalizeRawInput(raw);
      const parseRes = Engine.parseWithCYK(state.convResult, query);
      state.lastLabParse = parseRes;
      state.selectedTreeIdx = 0;

      if (el.labVerdictPill) {
        el.labVerdictPill.classList.remove('ok', 'ambig', 'bad');
        if (!parseRes.accepted) {
          el.labVerdictPill.classList.add('bad');
          el.labVerdictPill.textContent = parseRes.unknownTokens?.length
            ? `Từ lạ "${parseRes.unknownTokens[0]}"`
            : 'Ngoài L(G) ✕';
        } else if (parseRes.isAmbiguous) {
          const treeCount = Math.max(parseRes.originalTrees.length, parseRes.cnfTrees.length, 2);
          el.labVerdictPill.classList.add('ambig');
          el.labVerdictPill.textContent = `Đa nghĩa · ${treeCount} cây`;
        } else {
          el.labVerdictPill.classList.add('ok');
          el.labVerdictPill.textContent = 'Thuộc L(G) ✓';
        }
      }

      renderLabTreesAndSwitcher();
      renderCYKPyramid(parseRes);
      renderFormalSetsInspector(state.convResult);
      triggerReactorHighlight(parseRes, 0);
    }

    function renderLabTreesAndSwitcher() {
      const parseRes = state.lastLabParse;
      if (!parseRes) return;

      const origTrees = parseRes.originalTrees || [];
      const cnfTrees = parseRes.cnfTrees || [];
      const maxTrees = Math.max(origTrees.length, cnfTrees.length);

      if (el.treeSwitcherBar) {
        el.treeSwitcherBar.innerHTML = '';
        if (parseRes.accepted && maxTrees > 1) {
          el.treeSwitcherBar.classList.remove('is-hidden');
          for (let i = 0; i < maxTrees; i++) {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = `tree-switch-btn${i === state.selectedTreeIdx ? ' is-active' : ''}`;
            btn.textContent = `Cây #${i + 1}`;
            btn.addEventListener('click', () => {
              state.selectedTreeIdx = i;
              renderLabTreesAndSwitcher();
              triggerReactorHighlight(parseRes, i);
            });
            el.treeSwitcherBar.appendChild(btn);
          }
        } else {
          el.treeSwitcherBar.classList.add('is-hidden');
        }
      }

      const origTree = origTrees[state.selectedTreeIdx] || origTrees[0] || null;
      const cnfTree = cnfTrees[state.selectedTreeIdx] || cnfTrees[0] || null;

      if (el.origTreeMeta) {
        el.origTreeMeta.textContent = parseRes.accepted
          ? (origTrees.length > 1 ? `Cây #${state.selectedTreeIdx + 1}/${origTrees.length}` : 'Khôi phục N-nhánh')
          : 'Không có cây';
      }
      if (el.cnfTreeMeta) {
        el.cnfTreeMeta.textContent = parseRes.accepted
          ? (cnfTrees.length > 1 ? `Nhị phân #${state.selectedTreeIdx + 1}/${cnfTrees.length}` : 'Chuẩn nhị phân')
          : 'Không khớp';
      }

      const svgRenderer = (worldCtrl && worldCtrl.renderDualTreesSVG) || (WorldsMod && WorldsMod.renderDualTreesSVG);
      if (svgRenderer) {
        svgRenderer(el.origTreeSvg, el.cnfTreeSvg, origTree, cnfTree, state.theme);
      }
    }

    /* -----------------------------------------------------------------------
     * CYK Pyramid & Formal Sets Renderers
     * ----------------------------------------------------------------------- */
    function extractCYKCellGetter(table, n) {
      if (!Array.isArray(table) || n <= 0) return () => [];
      if (n === 1) {
        if (Array.isArray(table[1]) && Array.isArray(table[1][0])) return () => table[1][0];
        if (Array.isArray(table[0]) && Array.isArray(table[0][0])) return () => table[0][0];
        return () => [];
      }
      if (table.length === n + 1 && Array.isArray(table[1]) && table[1].length === n) {
        return (len, start) => (table[len] && table[len][start]) || [];
      }
      if (table.length === n) {
        const firstLen = Array.isArray(table[0]) ? table[0].length : 0;
        const lastLen = Array.isArray(table[n - 1]) ? table[n - 1].length : 0;
        if (firstLen === n && lastLen === 1) {
          return (len, start) => (table[len - 1] && table[len - 1][start]) || [];
        }
        if (firstLen === 1 && lastLen === n) {
          return (len, start) => (table[n - len] && table[n - len][start]) || [];
        }
        if (firstLen === n && lastLen === n) {
          const diagHasTerm = Array.isArray(table[1]?.[1]) && table[1][1].some((e) => e && e.terminal !== undefined);
          if (diagHasTerm) {
            return (len, start) => (table[start] && table[start][start + len - 1]) || [];
          }
          return (len, start) => (table[start] && table[start][len - 1]) || [];
        }
      }
      return (len, start) => (table[len - 1] && table[len - 1][start]) || [];
    }

    function renderCYKPyramid(parseRes) {
      if (!el.cykPyramidWrap) return;
      el.cykPyramidWrap.innerHTML = '';
      if (!parseRes) return;

      const tokens = parseRes.tokens || [];
      const n = tokens.length;

      if (n === 0) {
        const emptyBox = document.createElement('div');
        emptyBox.className = 'cyk-empty-notice';
        emptyBox.textContent = parseRes.accepted
          ? `Chuỗi rỗng ε được chấp nhận trực tiếp qua luật sinh ${fmtSym(state.convResult.final.start)} → ε.`
          : 'Chuỗi rỗng ε không thuộc L(G). Hãy nhập chuỗi có độ dài n ≥ 1 để xem Tháp CYK.';
        el.cykPyramidWrap.appendChild(emptyBox);
        return;
      }

      const getCell = extractCYKCellGetter(parseRes.table, n);
      const startSym = state.convResult?.final?.start;

      for (let len = n; len >= 1; len--) {
        const row = document.createElement('div');
        row.className = 'cyk-row';

        const lbl = document.createElement('span');
        lbl.className = 'cyk-row-label';
        lbl.textContent = `dài ${len}`;
        row.appendChild(lbl);

        for (let i = 0; i <= n - len; i++) {
          const entries = getCell(len, i) || [];
          const cell = document.createElement('div');
          cell.className = 'cyk-cell';

          if (!entries.length) {
            cell.classList.add('is-empty');
            cell.innerHTML = `<span class="cyk-cell-syms">∅</span><span class="cyk-cell-sub">[${i + 1}..${i + len}]</span>`;
          } else {
            const uniqueSyms = Array.from(new Set(entries.map((e) => fmtSym(e.symbol || e))));
            const isRootAccept = len === n && i === 0 && entries.some((e) => (e.symbol || e) === startSym);
            if (isRootAccept) cell.classList.add('is-accept-root');

            const firstObj = entries[0];
            let subDetail = `[${i + 1}..${i + len}]`;
            if (firstObj && firstObj.left && firstObj.right) {
              subDetail = `${fmtSym(firstObj.left)} + ${fmtSym(firstObj.right)}`;
            } else if (firstObj && firstObj.terminal !== undefined) {
              subDetail = `"${firstObj.terminal}"`;
            }

            cell.innerHTML = `<span class="cyk-cell-syms">${escapeHtml(uniqueSyms.join(', '))}</span><span class="cyk-cell-sub">${escapeHtml(subDetail)}</span>`;
          }
          row.appendChild(cell);
        }
        el.cykPyramidWrap.appendChild(row);
      }

      const tokRow = document.createElement('div');
      tokRow.className = 'cyk-row';
      const tokLbl = document.createElement('span');
      tokLbl.className = 'cyk-row-label';
      tokLbl.textContent = 'w =';
      tokRow.appendChild(tokLbl);

      tokens.forEach((t) => {
        const pill = document.createElement('div');
        pill.className = 'cyk-token-pill';
        pill.textContent = t;
        tokRow.appendChild(pill);
      });
      el.cykPyramidWrap.appendChild(tokRow);
    }

    function renderFormalSetsInspector(conv) {
      if (!el.setsInspectorWrap || !conv) return;
      el.setsInspectorWrap.innerHTML = '';

      const epsStep = conv.steps.find((s) => s.key === 'epsilon');
      const unitStep = conv.steps.find((s) => s.key === 'unit');
      const uselessSteps = conv.steps.filter((s) => s.key === 'useless' || s.key === 'useless_pre' || s.key === 'useless_post');

      const nullable = epsStep?.meta?.nullable || [];
      const unitPairs = unitStep?.meta?.unitPairs || [];

      const generatingSet = new Set();
      const reachableSet = new Set();
      const deadSet = new Set();
      const unreachSet = new Set();

      uselessSteps.forEach((st) => {
        (st.meta?.generating || []).forEach((v) => generatingSet.add(v));
        (st.meta?.reachable || []).forEach((v) => reachableSet.add(v));
        (st.meta?.deadVars || []).forEach((v) => deadSet.add(v));
        (st.meta?.unreachableVars || []).forEach((v) => unreachSet.add(v));
      });

      const deltaMap = new Map();
      unitPairs.forEach((pair) => {
        if (Array.isArray(pair) && pair.length >= 2) {
          const [a, b] = pair;
          if (!deltaMap.has(a)) deltaMap.set(a, new Set([a]));
          deltaMap.get(a).add(b);
        }
      });

      const termHelpers = conv.helperMap?.termWrappers
        ? Object.entries(conv.helperMap.termWrappers).map(([t, v]) => `${fmtSym(v)} → "${t}"`)
        : [];
      const binHelpers = conv.helperMap?.binHelpers
        ? Object.values(conv.helperMap.binHelpers).flat().map(fmtSym)
        : [];

      const cards = [
        {
          title: 'Tập khả rỗng Nullable (Định lý 5.3 — Slide 16)',
          desc: 'Các biến A có khả năng dẫn xuất ra chuỗi rỗng (A ⇒* ε):',
          pills: nullable.length ? nullable.map(fmtSym) : ['∅ (Không có luật sinh ε)'],
          cls: nullable.length ? 'ochre' : ''
        },
        {
          title: 'Bao đóng đơn vị Δ_A (Định lý 5.4 — Slide 18)',
          desc: 'Tập Δ_A = { B ∈ V | A ⇒* B qua các luật sinh đơn vị }:',
          pills: deltaMap.size
            ? Array.from(deltaMap.entries()).map(([a, set]) => `Δ_${fmtSym(a)} = {${Array.from(set).map(fmtSym).join(', ')}}`)
            : ['Không có dây chuyền đơn vị A → B'],
          cls: deltaMap.size ? 'cobalt' : ''
        },
        {
          title: 'Bổ đề 1: Biến sinh chuỗi kết thúc (Slide 13)',
          desc: 'Tập V₁ = { A ∈ V | ∃w ∈ T* : A ⇒* w } & biến chết bị loại:',
          customRender: (wrap) => {
            if (generatingSet.size === 0 && deadSet.size === 0) {
              wrap.innerHTML = '<span class="math-pill">Tất cả biến đều hữu ích</span>';
              return;
            }
            generatingSet.forEach((v) => {
              const sp = document.createElement('span');
              sp.className = 'math-pill pine';
              sp.textContent = `✓ ${fmtSym(v)}`;
              wrap.appendChild(sp);
            });
            deadSet.forEach((v) => {
              const sp = document.createElement('span');
              sp.className = 'math-pill terracotta';
              sp.textContent = `✕ Chết (Bổ đề 1): ${fmtSym(v)}`;
              wrap.appendChild(sp);
            });
          }
        },
        {
          title: 'Bổ đề 2: Biến dẫn xuất từ S (Slide 14–15)',
          desc: 'Tập V₂ = { X | S ⇒* αXβ } sau khi đã lọc Bổ đề 1:',
          customRender: (wrap) => {
            reachableSet.forEach((v) => {
              const sp = document.createElement('span');
              sp.className = 'math-pill pine';
              sp.textContent = `✓ Tới được: ${fmtSym(v)}`;
              wrap.appendChild(sp);
            });
            unreachSet.forEach((v) => {
              const sp = document.createElement('span');
              sp.className = 'math-pill terracotta';
              sp.textContent = `✕ Cô lập (Bổ đề 2): ${fmtSym(v)}`;
              wrap.appendChild(sp);
            });
            if (reachableSet.size === 0 && unreachSet.size === 0) {
              wrap.innerHTML = '<span class="math-pill">∅</span>';
            }
          }
        },
        {
          title: 'Biến phụ chuẩn hóa CNF (Định lý 5.5 — Slide 20–22)',
          desc: 'Biến bọc ký hiệu kết thúc C[a] và biến tách nhị phân Dᵢ:',
          span2: true,
          pills: [
            ...(conv.helperMap?.s0 ? [`Gốc mới: ${fmtSym(conv.helperMap.s0)}`] : []),
            ...termHelpers,
            ...Array.from(new Set(binHelpers)).map((d) => `Nhị phân: ${d}`)
          ],
          cls: 'cobalt'
        }
      ];

      cards.forEach((c) => {
        const card = document.createElement('div');
        card.className = `set-card${c.span2 ? ' span-2' : ''}`;
        card.innerHTML = `<div class="set-card-head">${escapeHtml(c.title)}</div><div class="set-card-desc">${escapeHtml(c.desc)}</div>`;
        const wrap = document.createElement('div');
        wrap.className = 'set-pill-wrap';

        if (c.customRender) {
          c.customRender(wrap);
        } else {
          const list = c.pills && c.pills.length ? c.pills : ['Không phát sinh biến phụ mới'];
          list.forEach((txt) => {
            const sp = document.createElement('span');
            sp.className = `math-pill${c.cls ? ` ${c.cls}` : ''}`;
            sp.textContent = txt;
            wrap.appendChild(sp);
          });
        }
        card.appendChild(wrap);
        el.setsInspectorWrap.appendChild(card);
      });
    }

    /* -----------------------------------------------------------------------
     * Modals: Tự soạn (.txt) & Xuất LaTeX / Markdown
     * ----------------------------------------------------------------------- */
    function openEditorModal() {
      if (!el.grammarModal) return;
      el.grammarEditorTextarea.value = state.currentGrammarText;
      el.editorTestInput.value = state.labDrawerOpen
        ? (el.labInput ? el.labInput.value : '')
        : joinTokensForGrammar(state.activeTokens);
      validateEditorLive();
      el.grammarBackdrop?.classList.remove('is-hidden');
      el.grammarModal.classList.remove('is-hidden');
      el.grammarEditorTextarea?.focus();
    }

    function closeEditorModal() {
      el.grammarBackdrop?.classList.add('is-hidden');
      el.grammarModal?.classList.add('is-hidden');
    }

    function validateEditorLive() {
      if (!el.grammarEditorTextarea || !el.grammarValidationMsg) return false;
      const text = el.grammarEditorTextarea.value;
      try {
        const parsed = Engine.parseGrammar(text);
        el.grammarValidationMsg.classList.remove('bad');
        el.grammarValidationMsg.classList.add('ok');
        el.grammarValidationMsg.textContent =
          `Hợp lệ (${parsed.chomskyType || 'CFG Loại 2'}) · Gốc: ${parsed.start} · |V|=${parsed.variables.length}, |T|=${parsed.terminals.length}, |P|=${parsed.productions.length}`;
        if (el.btnApplyGrammar) el.btnApplyGrammar.disabled = false;
        return true;
      } catch (err) {
        el.grammarValidationMsg.classList.remove('ok');
        el.grammarValidationMsg.classList.add('bad');
        el.grammarValidationMsg.textContent = err && err.message ? err.message : String(err);
        if (el.btnApplyGrammar) el.btnApplyGrammar.disabled = true;
        return false;
      }
    }

    function readTxtFileIntoEditor(file) {
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        el.grammarEditorTextarea.value = String(reader.result || '');
        validateEditorLive();
      };
      reader.readAsText(file, 'utf-8');
    }

    function openExportModal() {
      if (!el.exportModal || !state.convResult) return;
      refreshExportCode();
      el.exportBackdrop?.classList.remove('is-hidden');
      el.exportModal.classList.remove('is-hidden');
    }

    function closeExportModal() {
      el.exportBackdrop?.classList.add('is-hidden');
      el.exportModal?.classList.add('is-hidden');
    }

    function refreshExportCode() {
      if (!el.exportCodeBox || !state.convResult) return;
      if (state.exportTab === 'latex') {
        el.exportCodeBox.textContent = Engine.exportLatex
          ? Engine.exportLatex(state.convResult)
          : Engine.formatGrammar(state.convResult.final);
      } else {
        el.exportCodeBox.textContent = Engine.exportMarkdown
          ? Engine.exportMarkdown(state.convResult)
          : Engine.formatGrammar(state.convResult.final);
      }
    }

    /* -----------------------------------------------------------------------
     * Wire Event Listeners
     * ----------------------------------------------------------------------- */
    el.levelNav?.addEventListener('click', (e) => {
      const btn = e.target.closest('.level-pill');
      if (btn && btn.dataset.level) {
        switchLevel(btn.dataset.level, true);
      }
    });

    el.btnTheme?.addEventListener('click', () => {
      state.theme = state.theme === 'dark' ? 'light' : 'dark';
      document.documentElement.setAttribute('data-theme', state.theme);
      reactorCtrl?.setTheme?.(state.theme);
      worldCtrl?.setTheme?.(state.theme);
      if (state.labDrawerOpen) renderLabTreesAndSwitcher();
    });

    // Blueprint Card Controls
    el.btnStepPlay?.addEventListener('click', () => startBlueprintAutoPlay());
    el.btnResetBlueprint?.addEventListener('click', () => {
      toggleRulesPopover(false);
      if (state.labDrawerOpen) {
        loadLabPreset(state.labPresetIndex);
        reactorCtrl?.resetLayout?.();
        return;
      }
      const cfg = LEVEL_CONFIGS[state.activeLevel];
      if (cfg) {
        state.levelGrammars[state.activeLevel] = cfg.grammar;
        loadAndConvertGrammar(cfg.grammar, 'last');
        reactorCtrl?.resetLayout?.();
        state.activeTokens = splitStringIntoTokens(cfg.sampleValid);
        renderActionCards();
        renderSequenceTrackAndPreview();
        executeJourney(0);
      }
    });

    el.btnToggleRulesPopover?.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleRulesPopover();
    });
    el.btnCloseRulesPopover?.addEventListener('click', () => toggleRulesPopover(false));
    document.addEventListener('click', (e) => {
      if (
        state.rulesPopoverOpen &&
        el.rulesPopover &&
        !el.rulesPopover.contains(e.target) &&
        e.target !== el.btnToggleRulesPopover &&
        !el.btnToggleRulesPopover?.contains(e.target)
      ) {
        toggleRulesPopover(false);
      }
    });

    // Game Dock Controls
    el.btnLaunchJourney?.addEventListener('click', () => executeJourney(0));
    el.btnTokenBackspace?.addEventListener('click', () => {
      if (!state.activeTokens.length) return;
      state.activeTokens.pop();
      el.ambigArchToggle?.classList.add('is-hidden');
      renderSequenceTrackAndPreview();
    });
    el.btnTokenClear?.addEventListener('click', () => {
      state.activeTokens = [];
      el.ambigArchToggle?.classList.add('is-hidden');
      renderSequenceTrackAndPreview();
    });
    el.btnHintSample?.addEventListener('click', () => {
      const cfg = LEVEL_CONFIGS[state.activeLevel];
      if (!cfg) return;
      state.activeTokens = splitStringIntoTokens(cfg.sampleValid);
      renderSequenceTrackAndPreview();
      executeJourney(0);
    });

    // Lab Drawer Controls
    el.btnOpenLabDrawer?.addEventListener('click', openLabDrawer);
    el.btnCloseLabDrawer?.addEventListener('click', () => closeLabDrawer(true));
    el.labBackdrop?.addEventListener('click', () => closeLabDrawer(true));

    el.orderModeGroup?.addEventListener('click', (e) => {
      const btn = e.target.closest('.order-pill');
      if (!btn || !btn.dataset.order || btn.dataset.order === state.orderMode) return;
      state.orderMode = btn.dataset.order;
      el.orderModeGroup.querySelectorAll('.order-pill').forEach((p) => {
        p.classList.toggle('is-active', p.dataset.order === state.orderMode);
      });
      loadAndConvertGrammar(state.currentGrammarText, 'last');
      if (state.labDrawerOpen) {
        runLabCYK();
      } else {
        executeJourney(0);
      }
    });

    el.labPresetSelect?.addEventListener('change', () => {
      loadLabPreset(Number(el.labPresetSelect.value) || 0);
    });
    el.btnRunLabCYK?.addEventListener('click', () => runLabCYK());
    el.labInput?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        runLabCYK();
      }
    });

    el.labSubTabs?.addEventListener('click', (e) => {
      const tab = e.target.closest('.ed-tab');
      if (!tab || !tab.dataset.ltab) return;
      state.labSubTab = tab.dataset.ltab;
      el.labSubTabs.querySelectorAll('.ed-tab').forEach((b) => {
        b.classList.toggle('is-active', b.dataset.ltab === state.labSubTab);
      });
      el.labPanelTrees?.classList.toggle('is-hidden', state.labSubTab !== 'trees');
      el.labPanelCYK?.classList.toggle('is-hidden', state.labSubTab !== 'cyk');
      el.labPanelSets?.classList.toggle('is-hidden', state.labSubTab !== 'sets');
      if (state.labSubTab === 'trees') renderLabTreesAndSwitcher();
    });

    // Grammar Editor Modal Controls
    el.btnOpenEditor?.addEventListener('click', openEditorModal);
    el.btnCloseEditor?.addEventListener('click', closeEditorModal);
    el.btnCancelEditor?.addEventListener('click', closeEditorModal);
    el.grammarBackdrop?.addEventListener('click', closeEditorModal);
    el.grammarEditorTextarea?.addEventListener('input', validateEditorLive);

    el.grammarModal?.querySelectorAll('[data-insert]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const ins = btn.dataset.insert || '';
        const ta = el.grammarEditorTextarea;
        if (!ta) return;
        const start = ta.selectionStart || 0;
        const end = ta.selectionEnd || 0;
        const val = ta.value;
        ta.value = val.slice(0, start) + ins + val.slice(end);
        const cursorOffset = ins === '""' ? start + 1 : start + ins.length;
        ta.focus();
        ta.setSelectionRange(cursorOffset, cursorOffset);
        validateEditorLive();
      });
    });

    el.btnPickTxtFile?.addEventListener('click', () => el.grammarFileInput?.click());
    el.grammarFileInput?.addEventListener('change', () => {
      const f = el.grammarFileInput.files && el.grammarFileInput.files[0];
      if (f) readTxtFileIntoEditor(f);
      el.grammarFileInput.value = '';
    });

    el.grammarDropZone?.addEventListener('dragover', (e) => {
      e.preventDefault();
      el.grammarDropZone.classList.add('is-dragover');
    });
    el.grammarDropZone?.addEventListener('dragleave', () => {
      el.grammarDropZone.classList.remove('is-dragover');
    });
    el.grammarDropZone?.addEventListener('drop', (e) => {
      e.preventDefault();
      el.grammarDropZone.classList.remove('is-dragover');
      const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
      if (f) readTxtFileIntoEditor(f);
    });

    el.btnApplyGrammar?.addEventListener('click', () => {
      if (!validateEditorLive()) return;
      const newGrammar = el.grammarEditorTextarea.value;
      const testStr = el.editorTestInput ? el.editorTestInput.value.trim() : '';

      if (state.labDrawerOpen) {
        if (testStr !== '' && el.labInput) el.labInput.value = testStr;
        loadAndConvertGrammar(newGrammar, 'last');
        runLabCYK();
      } else {
        state.levelGrammars[state.activeLevel] = newGrammar;
        loadAndConvertGrammar(newGrammar, 'last');
        renderActionCards();
        if (testStr !== '') {
          state.activeTokens = splitStringIntoTokens(testStr);
        }
        renderSequenceTrackAndPreview();
        executeJourney(0);
      }
      closeEditorModal();
    });

    // Export Modal Controls
    el.btnOpenExport?.addEventListener('click', openExportModal);
    el.btnOpenExportFromRules?.addEventListener('click', () => {
      toggleRulesPopover(false);
      openExportModal();
    });
    el.btnOpenExportFromEditor?.addEventListener('click', () => {
      closeEditorModal();
      openExportModal();
    });
    el.btnCloseExport?.addEventListener('click', closeExportModal);
    el.exportBackdrop?.addEventListener('click', closeExportModal);

    el.exportTabs?.addEventListener('click', (e) => {
      const tab = e.target.closest('.ed-tab');
      if (!tab || !tab.dataset.etab) return;
      state.exportTab = tab.dataset.etab;
      el.exportTabs.querySelectorAll('.ed-tab').forEach((b) => {
        b.classList.toggle('is-active', b.dataset.etab === state.exportTab);
      });
      refreshExportCode();
    });

    el.btnCopyExport?.addEventListener('click', async () => {
      const text = el.exportCodeBox ? el.exportCodeBox.textContent : '';
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          await navigator.clipboard.writeText(text);
        }
        if (el.exportFeedbackMsg) {
          el.exportFeedbackMsg.textContent = 'Đã sao chép vào bộ nhớ tạm.';
        }
      } catch (_err) {
        if (el.exportFeedbackMsg) {
          el.exportFeedbackMsg.textContent = 'Nhấn Ctrl+C để sao chép.';
        }
      }
    });

    el.btnDownloadExport?.addEventListener('click', () => {
      const text = el.exportCodeBox ? el.exportCodeBox.textContent : '';
      const ext = state.exportTab === 'latex' ? 'tex' : 'md';
      const mime = state.exportTab === 'latex' ? 'application/x-tex' : 'text/markdown';
      const blob = new Blob([text], { type: `${mime};charset=utf-8` });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `chomsky_valley_${state.activeLevel}.${ext}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (!el.exportModal?.classList.contains('is-hidden')) {
          closeExportModal();
        } else if (!el.grammarModal?.classList.contains('is-hidden')) {
          closeEditorModal();
        } else if (state.labDrawerOpen) {
          closeLabDrawer(true);
        } else if (state.rulesPopoverOpen) {
          toggleRulesPopover(false);
        }
      }
    });

    // Boot Default Level 1
    populateLabSelect();
    switchLevel('level_1', true);
  }

  return {
    LEVEL_CONFIGS,
    WORLD_CONFIGS,
    LAB_PRESETS
  };
});
