# Sale One App

Ứng dụng di động hỗ trợ nhân viên kinh doanh và giao hàng (DMS) quản lý tuyến đi, check-in/check-out điểm bán, tạo đơn hàng, theo dõi KPI, nhiệm vụ và yêu cầu trả hàng/bảo hành.

## Công nghệ sử dụng

- **Nền tảng**: Expo SDK 58 (`~58.1.3`), React Native (`0.88.2`), React (`19.3.0` với `reactCompiler: true`), TypeScript (`~6.0.3`, `strict: true`)
- **Điều hướng**: Expo Router (`~58.1.0`, file-based routing, `typedRoutes: true`)
- **Server State & Data Fetching**: TanStack Query (`@tanstack/react-query`)
- **Client State**: Zustand (`zustand`)
- **Form & Validation**: React Hook Form (`react-hook-form`), Zod (`zod`), `@hookform/resolvers`
- **UI & Native APIs**: `@expo/ui`, `@expo/vector-icons`, `react-native-reanimated`, `react-native-gesture-handler`, `expo-image`, `expo-location`, `expo-image-picker`, `expo-image-manipulator`, `expo-secure-store`, `expo-crypto`
- **Linting**: ESLint 9 + `eslint-config-expo`

## Tính năng chính

- **Xác thực**: Đăng nhập phân quyền (`sale` / `driver`), lưu phiên bảo mật bằng `expo-secure-store`, tự động đăng xuất khi token hết hạn (`401`).
- **Tổng quan & KPI**: Theo dõi doanh thu, tiến độ tuyến trong ngày, đơn hàng hôm nay và KPI theo tháng/quý/năm.
- **Tuyến đi & Ghé thăm**: Xem tuyến hôm nay, quản lý/tạo/chỉnh sửa tuyến, bắt đầu tuyến, check-in GPS kèm ảnh chụp, check-out ghi nhận kết quả và kết thúc tuyến.
- **Khách hàng**: Tìm kiếm khách hàng, xem chi tiết công nợ/công nợ quá hạn, tạo khách hàng mới (kèm địa giới hành chính và avatar), quản lý ghi chú kinh nghiệm.
- **Sản phẩm & Đơn hàng**: Tra cứu danh sách sản phẩm, bảng giá theo khách hàng, chọn sản phẩm mua gần đây, lưu tạm giỏ hàng trên thiết bị (Zustand) và tạo đơn hàng.
- **Nhiệm vụ & Thông báo**: Danh sách nhiệm vụ theo trạng thái, hoàn thành/giải trình nhiệm vụ kèm ảnh; xem thông báo hệ thống/nội bộ và đánh dấu đã đọc.
- **Trả hàng & Bảo hành**: Tạo mới, chỉnh sửa và theo dõi trạng thái yêu cầu trả hàng / bảo hành.

## Cấu trúc thư mục

```text
src/
├── app/            # Các màn hình và navigator (Expo Router)
│   └── (tabs)/     # Tab chính: Tổng quan, Tuyến đi, Khách hàng, Đơn hàng, Cá nhân
├── components/     # UI components và modals dùng chung
├── constants/      # Cấu hình môi trường (env) và theme
├── contexts/       # AuthContext (hydrate phiên đăng nhập, signIn, signOut)
├── hooks/          # Custom hooks (useRefreshOnFocus, useTheme, ...)
├── lib/            # queryClient (xử lý 401 toàn cục, AppState focus) & queryKeys
├── mutations/      # TanStack Query mutation hooks theo từng domain (@/mutations)
├── queries/        # TanStack Query query/infiniteQuery hooks theo từng domain (@/queries)
├── schemas/        # Zod schemas và *FormValues types (@/schemas)
├── services/       # Hàm async gọi REST API thuần (fetch / XMLHttpRequest)
├── stores/         # Zustand stores cho client state (@/stores)
├── types/          # Toàn bộ interface/type của domain và API (@/types)
└── utils/          # Tiện ích format và secure storage
```

> Xem thêm quy ước phát triển và checklist mở rộng tính năng tại [AGENTS.md](./AGENTS.md).

## Cài đặt và chạy dự án

### 1. Cài đặt dependencies

```bash
npm install
```

*(Khi thêm thư viện mới tương thích Expo SDK, luôn dùng `npx expo install <package>`.)*

### 2. Cấu hình biến môi trường

Sao chép file mẫu `.env.example` thành `.env` và điền URL API:

```bash
EXPO_PUBLIC_API_URL=https://dms-api.wowup.asia
```

### 3. Khởi chạy

```bash
npm start            # Mở Expo Dev Server
npm run android      # Chạy trên Android
npm run ios          # Chạy trên iOS
npm run web          # Chạy bản Web
```

### 4. Kiểm tra mã nguồn

```bash
npx tsc --noEmit     # Kiểm tra TypeScript
npm run lint         # Chạy ESLint (npx expo lint)
```

## Build với EAS

Dự án đã cấu hình sẵn các build profile trong `eas.json` (`development`, `preview`, `production`):

```bash
npx eas-cli@latest build --profile development
npx eas-cli@latest build --profile preview
npx eas-cli@latest build --profile production
```
