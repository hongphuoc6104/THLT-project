# Chomsky Valley — Bản Vẽ Chuẩn Hóa CNF & Hành Trình 2D (60FPS)

> **Đề tài 8:** *"Viết demo đọc vào văn phạm và chuyển văn phạm đã cho về dạng chuẩn Chomsky (phải loại bỏ ký hiệu vô ích, luật sinh $\varepsilon$, luật sinh đơn vị), thực hiện từng bước."*  
> **Học phần:** Tin học lý thuyết (CT121 — Giảng viên: **Phạm Xuân Hiền**, Khoa KHMT — Trường CNTT & TT)  
> **Trọng tâm lý thuyết:** **Chương V — Văn phạm phi ngữ cảnh (CFG), Giản lược văn phạm & Dạng chuẩn Chomsky (CNF)** (Slide 1–34 & Tờ Bài tập Chương 5).

---

## 0. Chế độ trình chiếu từng bước (`present.html`) — dùng khi thuyết trình

`./run.sh` / `run.bat` mở thẳng trang này. Mỗi giai đoạn được tách thành nhiều **khung nhỏ**; mỗi khung chỉ làm một việc.

| Phím | Tác dụng |
| :--- | :--- |
| `→` / `Space` / `←` | Khung sau / khung trước |
| `0` … `6` | Nhảy tới giai đoạn |
| `F` | Toàn màn hình |

Bố cục cố định cho mọi khung: **trái** là văn phạm hiện tại (xanh = luật mới, đỏ gạch = bị xóa, vàng = đang xét); **phải** là câu hỏi của khung + quy tắc (định lý) + phần tính toán; **dưới** là một câu thuyết minh để đọc to.

| Giai đoạn | Các khung nhỏ |
| :--- | :--- |
| 0 · Nhập | Nhập/chọn bài mẫu → chẩn đoán từng luật sai chuẩn ở đâu, sẽ sửa ở bước nào |
| 1 · Loại ε (ĐL 5.3) | Từng vòng tính Nullable → (bọc S₀ nếu ε ∈ L) → từng luật: bảng giữ/bỏ biến nullable → xóa A → ε |
| 2 · Loại đơn vị (ĐL 5.4) | Đồ thị luật đơn vị → bảng Δ_A kèm đường đi → chép luật lên từng biến → xóa A → B |
| 3 · Loại vô ích (ĐL 5.2) | Vì sao Bổ đề 1 trước → từng vòng V1 → xóa biến chết → từng vòng V2 → xóa biến không tới được (chỉ ra biến *trở thành* vô ích do bước trước) |
| 4 · Thay kết thúc (ĐL 5.5a) | Luật vi phạm → từng ký hiệu a: thêm C_a → a, thay trong luật dài |
| 5 · Tách nhị phân (ĐL 5.5b) | Luật dài → từng luật: chuỗi D_i + cây nhị phân |
| 6 · Kết quả | Bảng tóm tắt các giai đoạn → kiểm tra chuỗi bằng tháp CYK + cây dẫn xuất |

**Kiểm chứng ngôn ngữ**: chân thẻ trái luôn liệt kê các chuỗi độ dài nhỏ mà văn phạm *hiện tại* sinh được và so với văn phạm gốc — trả lời ngay câu hỏi "bước này có làm đổi ngôn ngữ không?".

Mã nguồn: `js/cnf_steps.js` (sinh khung hình, chạy được trong Node) và `js/present_ui.js` (hiển thị). Kiểm thử: `tests/test_present_steps.py` — mọi khung của 17 bài mẫu đều giữ nguyên ngôn ngữ và khớp với `js/cnf_engine.js`.

---

## 1. Thiết Kế Tối Giản & Kiến Trúc Hai Khung Hình (`100vh`)

**Chomsky Valley** được thiết kế theo ngôn ngữ thị giác **Warm Editorial Indie-Studio** (cảm hứng từ *Monument Valley*, *Mini Metro*, *Dieter Rams* — nền giấy ấm `#F3EFE6`, mực than `#1F2421`, cùng 4 sắc tố khoáng tự nhiên: Đất nung `#C84B31`, Thông rừng `#2D6A4F`, Vàng đất `#D48C24`, Xanh đá `#2B597A`), tối giản chữ trên màn hình và trực quan hóa trực tiếp ý nghĩa hình học của chuẩn Chomsky:

1. **Khung Trái (34%) — Bản Vẽ CNF (`js/cnf_reactor_canvas.js`)**:
   - Đồ thị văn phạm tối giản 60FPS với nút viên nang tự co giãn, thanh chấm bước `0..6` và nút **`Chuẩn hóa`** chạy tự động từng bước.
   - Trực quan hóa gợn gió vàng khi khử $\varepsilon$, cung trượt xanh đá khi thu gọn dây chuyền đơn vị $\Delta_A$, khối đá đất nung nứt vỡ rơi xuống khi loại ký hiệu vô ích, và hiệu ứng nảy biến phụ nhị phân $C[a], D_i$.
   - Khay **`Bảng luật`** dạng popover gọn nhẹ (đóng mặc định) và khung **`Tự soạn (.txt)`** hỗ trợ kéo-thả tệp `.txt`.

2. **Khung Phải (66%) — Thung Lũng Chomsky 2D (`js/cnf_worlds_2d.js`, `js/app.js`)**:
   - **5 màn chơi tương ứng trọn vẹn các trọng tâm Đề tài 8**:
     - **Màn 1 (*Nhịp Cầu Đối Xứng*)**: Cô lập ký hiệu kết thúc & tách nhị phân `HànhTrình -> "bước" HànhTrình "bước" | "bắc_cầu"`, loại biến thừa `ĐáThừa`.
     - **Màn 2 · $\varepsilon$ (*Ngọn Gió Ẩn $\varepsilon$*)**: Khử luật sinh rỗng `ĐàGió -> "lướt" | ε` — chấp nhận cả `"nhảy bước"` (khôi phục lá $\varepsilon$) lẫn `"lướt nhảy bước"`.
     - **Màn 3 · Đơn vị (*Ròng Rọc Đơn Vị*)**: Khử dây chuyền đơn vị `HànhTrình -> NhịpĐơn -> KỹNăng`.
     - **Màn 4 · Vô ích (*Phế Tích Vô Ích*)**: Loại biến chết `HốĐen -> "bước" HốĐen` (Bổ đề 1) trước biến cô lập `CầuGãy -> "lướt"` (Bổ đề 2).
     - **Màn 5 · Đa nghĩa (*Đền Đa Nghĩa*)**: Luật `HànhTrình -> HànhTrình "nối" HànhTrình` sinh 2 cây cú pháp cho `"bắc_cầu nối nhảy nối bắc_cầu"`, chuyển đổi trực tiếp giữa **`Vòm #1`** và **`Vòm #2`**.
   - **Ngăn trượt `Giáo trình (17 bài)`**: Tích hợp đầy đủ 17 bài mẫu Slide & Bài tập Chương V, công tắc thứ tự **`Chuẩn Quốc tế`** vs **`Slide Chương V`**, **Cây cú pháp đôi SVG (Gốc $G$ & Nhị phân $G_{\text{CNF}}$)**, **Tháp quy hoạch động CYK**, bảng tập hợp ($\text{Nullable}, \Delta_A, V_1, V_2$) và xuất báo cáo **LaTeX (`.tex`) / Markdown (`.md`)**.

---

## 2. Ánh Xạ Thuật Toán Đề Tài 8 Với Chương V

| Bước trong `js/cnf_engine.js` | Căn cứ Chương V | Nội dung Toán học |
| :--- | :--- | :--- |
| **Bước 0 — Nạp & Kiểm tra CFG** (`parseGrammar`) | Slide 3–4 | Kiểm tra vế trái $\lvert\alpha\rvert = 1, \alpha \in V$ (Chomsky Loại 2); từ chối văn phạm Loại 0/1 (`AB -> BA`). |
| **Bước 1 — Bọc ký hiệu gốc $S_0 \to S$** (`start`) | Bảo toàn $\varepsilon \in L(G)$ | Thêm $S_0 \to S$ khi $S$ xuất hiện ở vế phải và $S \in \text{Nullable}$. |
| **Bước 2 — Loại bỏ luật sinh $\varepsilon$** (`epsilon`) | **Định lý 5.3** (Slide 16–17) | Tìm tập $\text{Nullable}$, sinh tổ hợp vế phải và giữ dẫn xuất gốc $\to \varepsilon$ nếu $\varepsilon \in L(G)$. |
| **Bước 3 — Loại bỏ luật sinh đơn vị** (`unit`) | **Định lý 5.4** (Slide 18–19) | Tính bao đóng $\Delta_A = \{ B \in V \mid A \Rightarrow^*_{\text{unit}} B \}$, chép luật không đơn vị, khử chu trình đơn vị. |
| **Bước 4 — Loại bỏ ký hiệu vô ích** (`useless`) | **Định lý 5.2** (Slide 12–15) | Chạy **Bổ đề 1** (Generating $V_1$) trước **Bổ đề 2** (Reachable $V_2$) đúng ví dụ bẫy Slide 15 (`S -> AB \| a; A -> a`). |
| **Bước 5 — Cô lập ký hiệu kết thúc** (`term`) | **Định lý 5.5a** (Slide 20–21) | Thay mỗi ký hiệu kết thúc $a$ trong luật dài $\ge 2$ bằng biến phụ $C_a \to a$. |
| **Bước 6 — Tách nhị phân vế phải dài** (`bin`) | **Định lý 5.5b** (Slide 20, 22) | Phân rã luật dài $\ge 3$ biến bằng $D_1, D_2, \dots$ về đúng chuẩn $A \to BC$ hoặc $A \to a$. |
| **Phân tích CYK & Khôi phục Cây Gốc** (`parseWithCYK`) | Định lý 5.1 & CYK | Quy hoạch động $O(n^3 \lvert P \rvert)$ dựng vòm nhị phân và khôi phục ngược cây dẫn xuất gốc $G$ (kể cả lá $\varepsilon$). |

---

## 3. Cài Đặt & Khởi Chạy Nhanh (Windows & Linux)

Trò chơi Web 2D viết thuần HTML5 Canvas / SVG / JavaScript nên chạy ngay không cần biên dịch. Bộ kịch bản đi kèm tự động thiết lập môi trường kiểm thử và mở trình duyệt:

### Trên Linux / macOS
```bash
chmod +x setup.sh run.sh
./setup.sh          # Kiểm tra môi trường & cài đặt pytest (tùy chọn)
./run.sh            # Khởi động máy chủ cục bộ (cổng 8765) & mở trình duyệt
```

### Trên Windows (CMD / Nhấp đúp chuột)
```bat
setup.bat           :: Thiết lập môi trường tự động (hỗ trợ đường dẫn có dấu cách)
run.bat             :: Khởi chạy máy chủ cục bộ & tự động mở Chomsky Valley
```

### Tùy chọn dòng lệnh & Kiểm thử tự động
- Đổi cổng hoặc chạy không mở trình duyệt: `./run.sh --port 8770 --no-open` (hoặc `run.bat --port 8770 --no-open`).
- Chạy trọn bộ kiểm thử tự động (`pytest` + `node`):
  ```bash
  ./run.sh --test
  # Hoặc chạy trực tiếp:
  pytest -v tests/test_cnf_game_2d.py
  ```
