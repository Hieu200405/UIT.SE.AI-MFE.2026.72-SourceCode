# Khởi chạy CI và Docker

## Docker Desktop trên Windows

Mở Docker Desktop, chờ engine sẵn sàng rồi chạy từ PowerShell tại thư mục gốc repo.

```powershell
docker version
docker compose version
Get-NetTCPConnection -State Listen -LocalPort 3000,3001,3002,3003,4000 -ErrorAction SilentlyContinue |
  Select-Object LocalAddress, LocalPort, OwningProcess
```

Nếu có ứng dụng đang chiếm cổng, tra tiến trình bằng `Get-Process -Id <OwningProcess>` và dừng phiên dev tương ứng tại terminal của nó. Compose cần các cổng 3000–3003 và 4000.

Trong một cửa sổ PowerShell mới, chạy lần đầu ở chế độ mock. Các biến bên dưới chỉ áp dụng cho cửa sổ này.

```powershell
$env:COMPOSE_DISABLE_ENV_FILE = '1'
$env:LLM_API_KEY = ''
$env:FACADE_DEV = '0'

docker compose config --quiet
docker compose up --build -d --wait --wait-timeout 120
docker compose ps
```

Kiểm tra cả năm dịch vụ. Kết quả Facade mong đợi là `ok: true`, `mode: mock` và `dev: false`.

```powershell
$endpoints = @(
  'http://localhost:3000/config.json'
  'http://localhost:3001/remoteEntry.js'
  'http://localhost:3002/remoteEntry.js'
  'http://localhost:3003/remoteEntry.js'
)
foreach ($url in $endpoints) {
  $response = Invoke-WebRequest -Uri $url -UseBasicParsing -TimeoutSec 10 -ErrorAction Stop
  "{0} {1}" -f $response.StatusCode, $url
}
Invoke-RestMethod -Uri 'http://localhost:4000/health' -TimeoutSec 10 -ErrorAction Stop
```

Mở [Host local](http://localhost:3000). Vào Practice, gửi một tin nhắn trong Chat rồi mở Progress và Profile. Kiểm tra từng màn tải được và Chat nhận phản hồi. Nếu Compose báo lỗi, xem `docker compose ps -a` và `docker compose logs --tail 80`. Khi xong, chạy `docker compose down` để dừng và giữ dữ liệu trong volume SQLite.

## GitHub Actions

Đưa commit cần kiểm vào pull request để chạy workflow `ci`. Bản `origin/main` đang lưu tại máy chưa có workflow này. Khi workflow có trên nhánh mặc định, có thể chọn **Actions → ci → Run workflow**, rồi chọn nhánh cần kiểm. Docker Desktop chỉ cần cho lần thử local. [Cách chạy workflow thủ công](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/manually-run-a-workflow)

Kiểm trạng thái ba job `verify`, `docker` và `mobile`. Job `docker` bắt đầu sau khi `verify` đạt. Job `mobile` kiểm typecheck, test và đóng gói Android trên runner, còn nghiệm thu Expo Go dùng phiếu riêng. Khi ghi kết quả, lưu commit SHA và đường dẫn run.
