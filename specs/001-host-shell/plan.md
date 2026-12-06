# Host — Plan hiện hành

Giữ ADR-001 dynamic remote loader và ADR-002 CSS scoping. Host sở hữu routing, RemoteSlot/Error Boundary, cấu hình Facade/Remote URL và feature flags. React/event-bus singleton theo webpack base. T205 đối chiếu các task H001–H010 với 22 ca E2E mới; không coi ghi chú trạng thái cũ là bằng chứng nghiệm thu.

T237: lấy trạng thái phiên từ Facade trước khi dựng Remote. Dựng lại Remote khi đổi giữa khách và tài khoản.
