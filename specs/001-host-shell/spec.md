# 001 — Host Shell

## Yêu cầu

- Host quản lý route, bố cục và điều hướng responsive theo [chuẩn Cu Tít](../../CuTit-Toi-De-Doc.html).
- Nạp ba Remote theo URL cấu hình. Mỗi Remote có Suspense, Error Boundary và Retry riêng.
- Chia sẻ React, React DOM và event bus dưới dạng singleton. Remote cô lập CSS và không import chéo.
- Host quản lý trạng thái phiên để nạp dữ liệu đúng người học. Hỗ trợ điều hướng bàn phím và theme sáng/tối.

## Nghiệm thu

E2E kiểm tra điều hướng, singleton, Remote lỗi và Retry. Build cả Host và ba Remote.
