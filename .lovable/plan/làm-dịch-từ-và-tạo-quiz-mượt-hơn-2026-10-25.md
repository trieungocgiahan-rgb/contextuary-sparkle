# Làm dịch từ và tạo quiz mượt hơn

## Vấn đề hiện tại
- Thêm từ: app chạy lần lượt 3 bước (kiểm tra chính tả → AI dịch toàn bộ → lưu), người dùng chỉ thấy nút quay vòng vài giây, không biết đang làm gì.
- Từ có sẵn trong kho SAT vẫn phải chờ AI dịch lại.
- Quiz: phải chờ tải danh sách từ mới hiện câu hỏi; giữa các câu không có chuyển động mượt.

## Đề xuất

### 1. Dịch từ nhanh hơn
- Nếu từ đã có trong kho 1000 từ SAT (đã dịch sẵn) → lưu ngay, không gọi AI (gần như tức thì).
- Kiểm tra chính tả và AI dịch chạy song song thay vì nối tiếp.
- Lưu bản dịch dùng chung: từ nào đã từng được dịch thì người sau dùng lại, không chờ AI.

### 2. Hiện kết quả ngay khi đang dịch
- Bấm "Thêm" → đóng hộp thoại, từ xuất hiện ngay đầu danh sách với trạng thái "Đang dịch…" (khung mờ nhấp nháy).
- Hiển thị từng bước: "Kiểm tra chính tả → Đang dịch → Xong".
- Nếu lỗi: từ hiện nút "Thử lại" thay vì biến mất.
- Có thể thêm nhiều từ liên tiếp, không phải chờ từ trước xong.

### 3. Quiz mượt hơn
- Tải sẵn danh sách từ khi người dùng mở màn hình chọn chế độ luyện tập, nên vào quiz là có câu hỏi ngay.
- Hiệu ứng chuyển câu nhẹ (trượt/mờ), phản hồi đúng/sai tức thì kèm tự sang câu sau (tùy chọn).
- Phím tắt 1–4 để chọn đáp án, Enter để sang câu.
- AI Challenge: tạo sẵn câu "Spot the misuse" tiếp theo trong lúc người dùng làm câu hiện tại.

## Chi tiết kỹ thuật
- `handleAdd`: tra `sat_words` trước; `Promise.all([validate, generate])`; optimistic insert vào cache `["words"]` với cờ pending, rollback/retry khi lỗi.
- Bảng cache dùng chung `word_details_cache` (word → JSON), server function đọc trước khi gọi Gemini.
- Prefetch `wordsQueryOptions` trong practice picker; `framer-motion` AnimatePresence giữa các câu; keyboard handler trong quiz.
- AI Challenge: prefetch misuse step kế tiếp.
