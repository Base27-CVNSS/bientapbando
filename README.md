# Atlas Studio · Biên tập bản đồ

Ứng dụng tiếng Việt để trình bày GeoTIFF đơn băng, vẽ và chỉnh lớp véc-tơ, tính thống kê vùng và xuất trang in. Mọi phép tính chạy trên thiết bị. Trình biên tập không cần tài khoản, khóa API, máy chủ xử lý hoặc kết nối mạng.

[**Tải mã nguồn ZIP**](https://github.com/Base27-CVNSS/bientapbando/archive/refs/heads/main.zip) · [Kết quả kiểm thử](https://github.com/Base27-CVNSS/bientapbando/actions/workflows/check.yml)

![Bản đồ địa hình Sa Pa giả lập xuất từ bộ vẽ](examples/sa-pa.webp)

## Dùng trên máy tính

1. Tải ZIP, giải nén và giữ nguyên cấu trúc thư mục. Mở **index.html** bằng Chrome hoặc Edge bản hiện hành. Không cần chạy npm.
2. Bấm **Thêm dữ liệu** để mở một hoặc nhiều ảnh. Mỗi GeoTIFF tạo một trang riêng. Để thực hành, dùng [ảnh thử 4 × 3 ô](examples/mau-utm.tif) và [vùng thử GeoJSON](examples/ranh-gioi.geojson). Chọn hai tệp cùng lúc hoặc mở ảnh trước.
3. Trong **Lớp bản đồ**, kéo đổi thứ tự, ẩn lớp bằng biểu tượng mắt, chỉnh màu và độ hiển thị. Dùng dấu ba chấm để đổi tên, di chuyển hoặc xóa lớp vẽ.
4. Chọn khổ giấy, hướng trang, lưới, thước tỷ lệ, mũi tên Bắc và chú giải trong **Bố cục**. Mục **Nội dung** cho phép sửa phông chữ, đơn vị, tác giả và nguồn.
5. Dùng **Dự án → Lưu bản đồ hiện tại** để lưu một tệp `.atlas` có thể mở lại. Hãy lưu từng trang trước khi tải lại hoặc đóng trình duyệt. Tệp dự án chứa cả dữ liệu gốc, nên cần xem xét trước khi chia sẻ.
6. Bấm **Xuất bản đồ** để tải trang hiện tại dạng PNG, PDF hoặc tất cả các trang dạng ZIP. Chọn **Thống kê** để tải bảng Excel và biểu đồ.

Có thể phục vụ thư mục gốc qua máy chủ tĩnh. Khi phát triển trên máy cá nhân, chạy `python -m http.server 8000` rồi mở [localhost](http://localhost:8000). Các đường dẫn tài nguyên đều tương đối.

## Quy tắc biên tập

| Thao tác | Cách sử dụng |
|---|---|
| V · Chọn | Kéo tâm điểm, nhãn hoặc đỉnh đường, vùng để di chuyển. Chọn trực tiếp tên lớp để sửa kiểu hiển thị. |
| H · Di chuyển | Kéo trang. Lăn chuột để phóng to, nhấn phần trăm để vừa trang. Mức phóng to chỉ tác động màn hình. |
| P / T | Đặt điểm hoặc thêm nhãn chữ. |
| L / G | Nhấp các đỉnh đường hoặc vùng rồi bấm **Xong** hay Enter. Esc hủy nét vẽ. |
| C · Cắt vùng | Kéo hình chữ nhật để cắt theo ranh giới ô. **Bỏ cắt vùng** khôi phục phạm vi gốc. |
| Ctrl+Z / Ctrl+Y | Hoàn tác và làm lại theo từng trang. |
| Ctrl+S / Ctrl+O | Lưu dự án hiện tại hoặc mở tệp. |
| F | Thu gọn hai bảng bên trên màn hình lớn. Trên màn hình hẹp, mở từng bảng bằng nút ở hai góc dưới. |

**Phân lớp và chú giải** nằm dưới bảng màu của lớp raster. Chọn dải liên tục, 5 khoảng tùy chỉnh, gợi ý NDVI, gợi ý nhiệt độ (°C) hoặc từng mã khi ảnh có tối đa 8 giá trị. Có thể đổi nhãn và màu của từng lớp. Mốc ngưỡng thuộc khoảng phía trên. Khi dùng chế độ phân lớp, bản đồ, chú giải, bảng thống kê và Excel dùng cùng mốc. Ngưỡng mặc định chỉ để thực hành, hãy kiểm tra đơn vị và dữ liệu trước khi phân tích.

Khi có nhiều trang, chọn trang trong bảng trái. **Áp dụng cả lô** đồng bộ bố cục, phông, thành phần và các mốc màu tuyệt đối. Kiểm tra các ảnh có cùng đơn vị trước khi đồng bộ. Mỗi tệp GeoJSON nạp kèm nhiều GeoTIFF sẽ phủ lên trang được mở cuối cùng.

## Dữ liệu và độ chính xác

- **Bản mẫu Sa Pa** là mô hình số giả lập. Tên, vị trí, dòng suối và giá trị chỉ phục vụ thực hành. Không dùng làm căn cứ đo đạc, khảo sát hoặc quyết định ngoài thực địa.
- **GeoTIFF** hỗ trợ TIFF cổ điển đơn băng, IFD đầu, hướng Bắc lên trên, dải hoặc ô lát, số nguyên 8/16/32 bit và số thực 32/64 bit, không nén, LZW hoặc Deflate. Hỗ trợ Predictor 2 cho số nguyên và Predictor 3 cho số thực. Giới hạn mỗi ảnh 64 MiB, 16.777.216 ô và 16.384 px mỗi chiều. Một phiên tối đa 12 bản đồ, 33.554.432 ô. Nên chia nhỏ ảnh trên thiết bị ít RAM.
- **GeoJSON** tối đa 5 MiB, tọa độ theo thứ tự kinh độ rồi vĩ độ WGS 84. Nhận điểm, đường, đa giác và dạng Multi. Trên bản mẫu chưa chỉnh, GeoJSON mở thành trang véc-tơ riêng. Khi phủ lên raster, trình chuyển tọa độ hỗ trợ EPSG 4326, 3857 và WGS 84 UTM 32601–32660, 32701–32760 trong vùng thích hợp. Với VN-2000 riêng từng tỉnh, cần chuyển dữ liệu về cùng hệ được hỗ trợ bằng công cụ GIS chuyên dụng trước khi chồng lớp.
- **Thống kê** dùng các ô hữu hạn sau khi loại NoData khai báo trong thẻ GDAL 42113. Chỉ tính ô có tâm nằm trong vùng và khung cắt, trừ lỗ, hợp vùng không đếm lặp. Khi dùng thang màu liên tục, ảnh có tối đa 12 giá trị khác nhau được thống kê theo từng mã. Với các ảnh có nhiều giá trị hơn, 10 khoảng dựa trên thang màu, hai khoảng ngoài cùng nhận cả giá trị ngoài thang. Độ lệch chuẩn tính cho tổng thể. Kết quả dùng giá trị ô lưu trong tệp, chưa áp hệ số hiệu chỉnh vật lý riêng của cảm biến.
- **Kiểm tra bằng dữ liệu thử** cho 11 ô hợp lệ, một ô NoData, trung bình 24/11. Lớp vùng đi kèm chọn 6 ô, tổng diện tích phẳng 0,06 ha. Mỗi ô có cạnh 10 m.
- **Tỷ lệ và diện tích** dựa trên tọa độ phẳng theo mét. Không tính với tọa độ độ, Web Mercator hoặc đơn vị chưa rõ. Hướng Bắc là hướng tăng Y của lưới. In PDF ở kích thước thực 100% để giữ tỷ lệ. Với dữ liệu thiếu định vị, tọa độ hiển thị theo ô ảnh.
- **Địa hình 3D** dùng lưới tam giác lấy mẫu trong khung cắt và độ nổi tương đối. Nếu ảnh đầu vào là chỉ số, trục đứng thể hiện chỉ số đó. Chỉ diễn giải là độ cao địa hình khi dùng DEM phù hợp.
- **Đầu ra** gồm PNG có thẻ pHYs 11.811 điểm/mét, PDF một trang chứa ảnh JPEG chất lượng cao theo đúng khổ A3/A4/A5, ZIP chứa các trang PNG, Excel XLSX, metadata JSON và dự án Atlas. Độ phân giải in 300 DPI không làm tăng độ phân giải khảo sát. PNG và PDF là trang trình bày. Phiên bản này chưa ghi lại GeoTIFF, chưa ghép DEM, chưa đọc BigTIFF, Shapefile hay ảnh đa băng.

## Kiểm thử và cấu trúc mã

Dùng Node.js 22 trở lên. Kiểm thử lõi không cần cài gói. Kiểm thử trình duyệt cần Playwright Core và Chrome.

```sh
node --test tests/core.test.cjs
npm install --no-save --ignore-scripts playwright-core@1.52.0
BROWSER=/usr/bin/google-chrome node tests/browser.cjs
```

| Tệp | Vai trò |
|---|---|
| `src/tiff.js` | Đọc thẻ TIFF, GeoKeys, giải nén và giải mã ô |
| `src/geo.js`, `src/classes.js` | Tọa độ, mặt nạ vùng, bảng màu, thống kê và bóng địa hình |
| `src/render.js` | Bố cục và bộ vẽ chung cho màn hình, PNG, PDF |
| `src/studio.js`, `src/editor.js`, `src/main.js` | Trạng thái từng trang, giao diện và thao tác vẽ |
| `src/io.js`, `src/export.js` | Nạp và lưu dự án, đóng gói tệp |
| `src/inspect.js`, `src/terrain.js` | Metadata, thống kê, biểu đồ và bề mặt 3D |
| `src/sample.js` | Sinh mô hình giả lập có thể tái lập |
| `tests/` | Tệp thử, kiểm thử dữ liệu và thao tác giao diện |

Phông [Inter](assets/Inter-LICENSE.txt) và biểu tượng [Lucide](assets/Lucide-LICENSE.txt) đi kèm giấy phép riêng. Ứng dụng được viết độc lập theo các thao tác biên tập đã khảo sát. Các dịch vụ tài khoản và tài nguyên riêng của trang tham khảo không được tích hợp.
