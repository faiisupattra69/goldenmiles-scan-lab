# หน้าทดลองสแกน · GoldenMiles Saver

หน้าทดลองสำหรับถ่ายหรือเลือกรูปหน้าปัดรถ บิลน้ำมัน หรือหน้ารายได้ แล้วให้ตัวเลขเข้าช่องเอง
รูปถูกอ่านในเครื่องผู้ใช้ ไม่มีการอัปโหลด และไม่บันทึกลงแอปจริง

## ของคนอื่นที่ใช้ในนี้
- PaddleOCR (PP-OCRv4 detection, PP-OCRv4 recognition, PP-OCRv5 Thai recognition) © PaddlePaddle Authors, Apache License 2.0 — https://github.com/PaddlePaddle/PaddleOCR · แปลงเป็น ONNX แบบ fp16 และเก็บเป็น base64 ในไฟล์ `det.json`, `rec-*.json`
- ONNX Runtime Web © Microsoft, MIT License — https://github.com/microsoft/onnxruntime
- โลโก้แอปคนขับ (`logo-*.webp`) เป็นเครื่องหมายการค้าของเจ้าของแต่ละราย ใช้เพื่อบอกชื่อแอปเท่านั้น ไม่ได้เป็นพาร์ตเนอร์กัน
- ฟอนต์ Anuphan © Cadson Demak, SIL Open Font License 1.1

## ตัวล็อกกันข้อมูลออก
`index.html` มี Content-Security-Policy ที่ให้ต่อได้เฉพาะเว็บนี้เอง ตัวอ่านรูปติดล็อกเดียวกัน แก้ `index.html` แล้วต้องรัน `python3 lock.py`
