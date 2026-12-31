# Kiểm định WGS 84 và VN-2000

## Chọn đúng hệ nguồn và hệ trình bày

**Hệ nguồn** xác định ý nghĩa tọa độ của các ô và lớp vẽ. **Hệ trình bày** xác định cách vẽ chúng trên trang. Atlas giữ các đỉnh và ô theo hệ nguồn khi đổi hệ trình bày. Mở **Bố cục → Hệ tọa độ và tỷ lệ** hoặc bấm mã EPSG ở thanh dưới.

| Hệ | EPSG | Đơn vị | Cách dùng |
|---|---|---|---|
| WGS 84 địa lý | 4326 | Độ | Kinh vĩ tuyến |
| VN-2000 địa lý | 4756 | Độ | Kinh vĩ tuyến trên VN-2000 |
| WGS 84 UTM 48N, 49N | 32648, 32649 | m | Kinh tuyến trục 105°Đ, 111°Đ. k₀ = 0,9996 |
| VN-2000 UTM 48N, 49N | 3405, 3406 | m | Cùng kinh tuyến trục UTM, khác hệ quy chiếu |
| VN-2000 TM-3 | 5896–5899, 9205–9218 | m | 18 định nghĩa. k₀ = 0,9999. Kiểm tra hồ sơ địa phương |
| Web Mercator | 3857 | m | Giữ hệ nguồn hoặc đổi sang hệ hỗ trợ. Khóa thước và diện tích trên lưới Web Mercator |

Các cặp tọa độ địa lý trong ứng dụng được xử lý theo thứ tự **kinh độ, vĩ độ**. Với tọa độ chiếu, thứ tự là **Đông, Bắc**. Hồ sơ đo đạc Việt Nam có thể ghi X là Bắc và Y là Đông. Kiểm tra hướng từng trục trước khi nhập.

- Ảnh có mã EPSG được đọc theo mã nguồn của ảnh. Với tệp có định vị nhưng thiếu EPSG, chỉ gán hệ sau khi kiểm tra hồ sơ kỹ thuật. Đổi hệ trình bày không sửa tệp nguồn.
- GeoJSON thông thường dùng kinh độ, vĩ độ WGS 84 theo [RFC 7946](https://www.rfc-editor.org/rfc/rfc7946#section-4). Atlas cũng đọc khai báo cũ dạng crs.properties.name bằng mã EPSG rõ ràng, ví dụ EPSG:9210. Không suy đoán hệ địa phương từ riêng giá trị tọa độ.
- Với dữ liệu TP.HCM, EPSG:32648 phù hợp khi tài liệu nguồn ghi WGS 84 / UTM 48N. Nếu hồ sơ ghi VN-2000 TM-3, kinh tuyến trục 105°45′Đ, chọn **EPSG:9210**. Quy đổi 105°45′ thành 105,75°. Tên địa danh trong danh sách là gợi ý theo phạm vi EPSG, không thay thế hồ sơ hoặc quyết định áp dụng cho khu đo sau điều chỉnh địa giới.
- Giao diện hỗ trợ các múi 48N và 49N ở Việt Nam. Bộ đọc còn nhận các mã WGS 84 UTM Bắc và Nam khác. Không tự suy ra múi từ tên tỉnh. Cảnh báo phạm vi chỉ là kiểm tra sơ bộ tại tâm, không phải phép kiểm tra ranh giới pháp lý.
- Khi đổi hệ hoặc nắn ảnh xoay, lấy mẫu gần nhất trên ảnh màu theo phép biến đổi ngược. Các ô được lấy từ dữ liệu nguồn ở chế độ thống kê. Đỉnh véc-tơ được chiếu lại, các đoạn giữa đỉnh là đường thẳng. Nên tăng mật độ đỉnh khi cần mô tả đường dài.

## Đối chiếu độc lập

Phép đổi datum dùng bảy tham số trong [Quyết định 05/2007/QĐ-BTNMT](https://vanban.chinhphu.vn/?docid=21337&pageid=27160), theo [EPSG:6960](https://epsg.io/6960), chiều VN-2000 sang WGS 84, quy ước xoay hệ trục. Chiều ngược dùng phép nghịch đảo. Dùng độ cao ellipsoid đầu vào bằng 0 cho phép đổi 2D, bỏ độ cao đầu ra. Không dùng phép chuyển riêng cho một số lô ở Đồng bằng sông Cửu Long [EPSG:5194](https://epsg.io/5194).

Tại 106,700000°Đ và 10,780000°B trên WGS 84, kết quả tính bằng PROJ khi chỉ định 6960 như sau.

| Hệ đích | Kinh độ hoặc E | Vĩ độ hoặc N |
|---|---:|---:|
| VN-2000 địa lý | 106,698213743° | 10,781018491° |
| WGS 84 / UTM 48N | 685.876,424 m | 1.192.169,982 m |
| VN-2000 / UTM 48N | 685.680,438 m | 1.192.281,558 m |
| VN-2000 / TM-3 105°45′Đ | 603.697,762 m | 1.192.284,910 m |

Tại điểm trên, cấu hình tự chọn của bản PROJ dùng để rà soát đã chọn bộ tham số 5194, làm E và N của EPSG:9210 khác khoảng 0,80 m theo khoảng cách phẳng so với 6960. Khi so sánh phần mềm, cần cùng phép chuyển datum, chiều, đơn vị và trật tự trục.

Chạy **python3 tests/proj-reference.py** trên Linux có libproj.so.25 và proj.db để dựng lại 15 dòng tham chiếu tại 5 điểm. Chạy **node --test tests/core.test.cjs** để đối chiếu thuận và nghịch. Ngưỡng kiểm thử số học với PROJ là 0,001 m cho từng trục chiếu và 10⁻⁹ độ cho tọa độ địa lý. Dung sai khép vòng riêng là 0,002 m vì phép biến đổi 2D loại độ cao trung gian.

**Dung sai so sánh số học không phải độ chính xác ngoài thực địa.** EPSG nêu độ chính xác phép chuyển 6960 ở mức 1 m và phạm vi trên đất liền Việt Nam. Cần kiểm tra với điểm khống chế được xác nhận trước khi sử dụng cho công việc đo đạc. Ứng dụng không chứng nhận độ chính xác địa chính.

## Tỷ lệ, lưới và khổ in

Mỗi tỷ lệ được tính từ kích thước **khung bản đồ**, sau khi trừ lề và chú giải. Atlas dùng cùng hệ số hình học cho cả hai trục. Khi khóa tỷ lệ khiến khung không chứa toàn bộ dữ liệu, trang lấy phần giữa và hiện cảnh báo. Chọn **Vừa khung** để đưa toàn bộ vùng cắt lên trang.

- Lưới phẳng dùng cùng bước E và N. Có thể chọn 2, 5, 10 km hoặc để tự động. Nếu nhãn quá dày, chỉ ghi một số nhãn và giữ nguyên khoảng cách đường lưới. Nếu chính đường lưới quá dày, cần chọn bước lớn hơn trước khi xuất. Hệ địa lý vẽ kinh vĩ tuyến theo độ. Khoảng cách bằng nhau theo độ không có nghĩa là bằng nhau theo mét.
- Tỷ lệ lưới có mẫu số M = D × 1.000 / d, trong đó D tính theo mét và d tính theo mm. Số pixel lý thuyết là P = D × DPI / (0,0254 × M).
- Với M = 210.783, thước 5 km dài **23,721078 mm** hoặc **280,170213 px** ở 300 DPI. Đo giữa tâm hai vạch cuối. Phần mực ngoài mép có thể rộng hơn do bề dày nét.
- PDF chứa ảnh in trên trang đúng kích thước vật lý. Đây là PDF thông thường, chưa có tham chiếu GeoPDF. Chọn kích thước thực, in 100%. Nếu co đồng dạng 50% trong Word, tỷ lệ số thực tế thành **1:421.566**. Thước đồ họa co cùng hình, vẫn có thể dùng. Không kéo giãn riêng một trục.
- Mũi tên Bắc theo hướng tăng N của lưới. Hệ số k hiển thị tại tâm và bốn góc là hệ số chiều dài cục bộ của phép chiếu. Khoảng cách ellipsoid cục bộ xấp xỉ khoảng cách lưới chia k. Ứng dụng chưa hiệu chỉnh độ cao và không sử dụng phép chia tại tâm để suy ra chiều dài trắc địa chính xác của một đường dài.

### Kết quả thử trên PNG từ Atlas

[Lần kiểm thử Chrome](https://github.com/Base27-CVNSS/bientapbando/actions/runs/52918098693) tải PNG A4 ngang sau khi chuyển mẫu Sa Pa giả lập từ EPSG:32648 sang EPSG:9208. Phép đo theo tâm hai vạch cho 280,5 px, trong khi tính cả bề rộng mực ngoài viền cho 284 px. Sai lệch so với lý thuyết khi đo tâm là 0,33 px, khoảng 0,028 mm ở 300 DPI. Bài thử này kiểm tra ảnh số, chưa bao gồm độ co giấy hay sai số máy in.

### Đọc các ảnh tham khảo

Ba bản xem trước MapBatch trong gói tài nguyên tham khảo có thông số khác nhau.

| Mẫu | Kích thước bản xem trước | Tỷ lệ ghi trên hình |
|---|---:|---:|
| [Khung bốn cạnh](https://batch-map-renderer.onrender.com/templates/t1.webp) | 720 × 570 px | 1:239.503 |
| [A4 đứng](https://batch-map-renderer.onrender.com/templates/t3.webp) | 509 × 720 px | 1:189.619 |
| [A4 ngang](https://batch-map-renderer.onrender.com/templates/t4.webp) | 720 × 509 px | 1:181.193 |

Trường hợp 1:210.783 được kiểm tra độc lập trên trang do Atlas dựng. Khoảng lưới 8 km và 6 km tạo ô phẳng 48 km². Hai bước khác nhau chưa chứng minh hình bị kéo giãn. Cần so hai mẫu số tỷ lệ từ chính các khoảng cách in trên hai trục. Không thể suy ra DPI của ảnh gốc hoặc cách máy chủ tính diện tích từ ảnh xem trước.

## Diện tích, biên và NoData

Với X = a + bi + cj và Y = d + ei + fj, diện tích phẳng một ô là |bf − ce|. Tính ha bằng cách nhân tổng trọng số ô hợp lệ với diện tích này rồi chia 10.000. Chẳng hạn ma trận hai hàng (10, 3) và (2, −10) cho 106 m² mỗi ô. Ảnh xoay hoặc xiên được nắn để trình bày 2D, còn cắt vùng cho ra khung bao theo hàng và cột nguồn.

1. Quy tắc **Tâm ô** xét tâm i + 0,5 và j + 0,5. Nhiều đa giác có thể hợp lại mà không đếm trùng. Loại vùng lỗ.
2. Quy tắc **Tỷ phần giao** áp dụng cho một đa giác hợp lệ. Thuật toán cắt đường bao theo ô trong tọa độ pixel, trừ diện tích lỗ. Trọng số dùng cho số ô quy đổi, trung bình, độ lệch chuẩn, phần trăm theo ô và diện tích. Không áp dụng cộng chồng tỷ phần cho đa giác giao nhau. Cần sửa các vùng tự cắt trước khi nhập.
3. Ô NoData và giá trị không hữu hạn không vào mẫu số. Tỷ lệ phần trăm trên biểu đồ là tỷ lệ theo số ô hoặc số ô quy đổi, có thể khác tỷ lệ theo diện tích ellipsoid.
4. Với lưới phẳng TM/UTM, diện tích ellipsoid ước tính từ diện tích nguồn chia k². Giá trị được nội suy trên mạng mẫu cách nhau tối đa khoảng 2 km hoặc lấy tại tâm ô nếu ô thô hơn. Với ô kinh vĩ độ thẳng trục, tích phân diện tích dải giữa hai vĩ tuyến trên ellipsoid WGS 84. Với ô độ xoay, ước lượng qua hệ số diện tích địa phương. Tỷ phần ô biên nhân diện tích toàn ô, nên kết quả ellipsoid vẫn là gần đúng.
5. Nếu khóa tỷ lệ làm khuất bớt dữ liệu, có thể chọn **Bên trong khung in khóa tỷ lệ** ở Thống kê. Mặc định phân tích toàn bộ vùng nguồn sau cắt. Thay đổi hệ trình bày không thay đổi diện tích theo lưới nguồn. Các trường EPSG nguồn, EPSG trình bày và phương pháp biên được lưu trong Excel.

### Tài liệu kỹ thuật

- [ArcGIS Pro · Grids and graticules](https://pro.arcgis.com/en/pro-app/3.5/help/layouts/grids-and-graticules.htm) và [Scale bars](https://pro.arcgis.com/en/pro-app/3.6/help/layouts/scale-bars.htm)
- [GDAL · Phép biến đổi affine](https://gdal.org/en/stable/tutorials/geotransforms_tut.html)
- [PROJ · Transverse Mercator](https://proj.org/en/stable/operations/projections/tmerc.html) và [Helmert](https://proj.org/en/stable/operations/transformations/helmert.html)
- [EPSG:32648](https://epsg.io/32648), [EPSG:3405](https://epsg.io/3405), [EPSG:3406](https://epsg.io/3406), [EPSG:4756](https://epsg.io/4756), [EPSG:9210](https://epsg.io/9210)
