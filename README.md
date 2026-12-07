# Chuyển đổi CFG → Dạng chuẩn Chomsky (CNF)

Nhóm 10 — Tin học lý thuyết (CT121, GVHD: ThS. Phạm Xuân Hiền).

## Cấu trúc dự án (tách riêng Logic & Giao diện)

- `core/` — **100% thuật toán THLT bằng Python thuần (không dính code giao diện)**:
  - `core/grammar.py`: mô hình dữ liệu `EPS`, `Rule`, `Grammar` ($G = (V, T, P, S)$).
  - `core/parser.py`: `tokenize_rhs`, `parse_grammar` (tách token & đọc văn phạm đầu vào).
  - `core/step1_epsilon.py`: `find_nullable`, `nullable_positions`, `eliminate_epsilon` — Định lý 5.3 (loại luật sinh $\varepsilon$).
  - `core/step2_unit.py`: `is_unit_rule`, `compute_unit_closure`, `eliminate_unit` — Định lý 5.4 (loại luật đơn vị $\Delta_A$).
  - `core/step3_useless.py`: `lemma1_generating`, `lemma2_reachable`, `eliminate_useless` — Định lý 5.2 (Bổ đề 1 $V'$, Bổ đề 2 $V', T'$).
  - `core/step4_terminals.py`: `unique_var_name`, `isolate_terminals` — Định lý 5.5 Bước 2 ($C_a \to a$).
  - `core/step5_binarize.py`: `binarize_long_rules` — Định lý 5.5 Bước 3 ($D_1, D_2, \dots$).
  - `core/cnf.py`: `classify_rule`, `is_cnf`, `convert_to_cnf` (kiểm tra & chạy đủ 5 bước sang CNF).
- `presenter/step_recorder.py`: gọi trực tiếp các hàm trong `core/` qua `on_event` để đóng gói từng bước thành JSON khung hình cho trình chiếu.
- `web/`: giao diện web thuần HTML/CSS/JS (`index.html`, `present.css`, `present_ui.js`).
- `app.py`: máy chủ HTTP Python phục vụ `web/` và API `POST /api/build`.

## Khởi chạy & kiểm thử

```bash
./run.sh          # Mở trình chiếu tại http://localhost:8765 (Windows: run.bat)
./run.sh --test   # Chạy kiểm thử tự động pytest
```
