

export enum Role {
  ADMIN = 'ADMIN',
  MANAGER = 'MANAGER',
  DOCTOR = 'DOCTOR',
  RECEPTIONIST = 'RECEPTIONIST',
  PHARMACIST = 'PHARMACIST',
  STAFF = 'STAFF',
  PET_OWNER = 'PET_OWNER',
}

export const BRANCH_SCOPED_ROLES: Role[] = [
  Role.MANAGER,
  Role.DOCTOR,
  Role.RECEPTIONIST,
  Role.PHARMACIST,
  Role.STAFF,
];

export const STAFF_ROLES: Role[] = [Role.ADMIN, ...BRANCH_SCOPED_ROLES];

export enum EmployeeStatus {
  PROBATION = 'PROBATION',
  ACTIVE = 'ACTIVE',
  SUSPENDED = 'SUSPENDED',
  RESIGNED = 'RESIGNED',
}

export const EMPLOYEE_STATUS_LABEL_VI: Record<EmployeeStatus, string> = {
  [EmployeeStatus.PROBATION]: 'Thử việc',
  [EmployeeStatus.ACTIVE]: 'Đang làm việc',
  [EmployeeStatus.SUSPENDED]: 'Tạm đình chỉ',
  [EmployeeStatus.RESIGNED]: 'Đã nghỉ việc',
};

export enum Gender {
  MALE = 'MALE',
  FEMALE = 'FEMALE',
  HERMAPHRODITE = 'HERMAPHRODITE',
  ASEXUAL = 'ASEXUAL',
}

export enum PriorityColor {
  RED = 'RED',
  ORANGE = 'ORANGE',
  YELLOW = 'YELLOW',
  BLUE = 'BLUE',
  GREEN = 'GREEN',
}

export const PRIORITY_COLOR_LABEL_VI: Record<PriorityColor, string> = {
  [PriorityColor.RED]: 'Đỏ - Cấp cứu',
  [PriorityColor.ORANGE]: 'Cam - Khẩn cấp',
  [PriorityColor.YELLOW]: 'Vàng - Cần theo dõi',
  [PriorityColor.BLUE]: 'Xanh dương - Nhẹ',
  [PriorityColor.GREEN]: 'Xanh lá - Định kỳ',
};

export enum Permission {
  CUSTOMER_VIEW = 'CUSTOMER_VIEW',
  CUSTOMER_CREATE = 'CUSTOMER_CREATE',
  CUSTOMER_UPDATE = 'CUSTOMER_UPDATE',
  CUSTOMER_DELETE = 'CUSTOMER_DELETE',

  PET_VIEW = 'PET_VIEW',
  PET_CREATE = 'PET_CREATE',
  PET_UPDATE = 'PET_UPDATE',
  PET_DELETE = 'PET_DELETE',

  APPOINTMENT_VIEW = 'APPOINTMENT_VIEW',
  APPOINTMENT_CREATE = 'APPOINTMENT_CREATE',
  APPOINTMENT_UPDATE = 'APPOINTMENT_UPDATE',
  APPOINTMENT_CANCEL = 'APPOINTMENT_CANCEL',

  QUEUE_VIEW = 'QUEUE_VIEW',
  QUEUE_MANAGE = 'QUEUE_MANAGE',

  MEDICAL_RECORD_VIEW = 'MEDICAL_RECORD_VIEW',
  MEDICAL_RECORD_CREATE = 'MEDICAL_RECORD_CREATE',
  MEDICAL_RECORD_UPDATE = 'MEDICAL_RECORD_UPDATE',

  PRESCRIPTION_VIEW = 'PRESCRIPTION_VIEW',
  PRESCRIPTION_CREATE = 'PRESCRIPTION_CREATE',
  PRESCRIPTION_DISPENSE = 'PRESCRIPTION_DISPENSE',

  VACCINATION_VIEW = 'VACCINATION_VIEW',
  VACCINATION_CREATE = 'VACCINATION_CREATE',

  LABORATORY_VIEW = 'LABORATORY_VIEW',
  LABORATORY_RESULT_ENTER = 'LABORATORY_RESULT_ENTER',

  CATALOG_VIEW = 'CATALOG_VIEW',
  CATALOG_MANAGE = 'CATALOG_MANAGE',

  INVENTORY_VIEW = 'INVENTORY_VIEW',
  INVENTORY_IMPORT = 'INVENTORY_IMPORT',
  INVENTORY_EXPORT = 'INVENTORY_EXPORT',

  POS_SELL = 'POS_SELL',

  INVOICE_VIEW = 'INVOICE_VIEW',
  INVOICE_CREATE = 'INVOICE_CREATE',
  PAYMENT_CREATE = 'PAYMENT_CREATE',
  PAYMENT_REFUND = 'PAYMENT_REFUND',

  EMPLOYEE_MANAGE = 'EMPLOYEE_MANAGE',
  BRANCH_MANAGE = 'BRANCH_MANAGE',
  ROLE_MANAGE = 'ROLE_MANAGE',
  REPORT_VIEW = 'REPORT_VIEW',
  AUDIT_VIEW = 'AUDIT_VIEW',
}

export enum CommonSymptom {
  SKIN_ALLERGY = 'SKIN_ALLERGY',
  EAR_INFECTION = 'EAR_INFECTION',
  VOMITING = 'VOMITING',
  DIARRHEA = 'DIARRHEA',
  HEMATURIA = 'HEMATURIA',
  LOSS_OF_APPETITE = 'LOSS_OF_APPETITE',
  WEIGHT_LOSS = 'WEIGHT_LOSS',
  HYPERACTIVITY = 'HYPERACTIVITY',
}

export const COMMON_SYMPTOM_LABEL_VI: Record<CommonSymptom, string> = {
  [CommonSymptom.SKIN_ALLERGY]: 'Dị ứng da',
  [CommonSymptom.EAR_INFECTION]: 'Viêm tai',
  [CommonSymptom.VOMITING]: 'Nôn mửa',
  [CommonSymptom.DIARRHEA]: 'Tiêu chảy',
  [CommonSymptom.HEMATURIA]: 'Tiểu ra máu',
  [CommonSymptom.LOSS_OF_APPETITE]: 'Chán ăn',
  [CommonSymptom.WEIGHT_LOSS]: 'Sụt cân',
  [CommonSymptom.HYPERACTIVITY]: 'Tăng động',
};

export enum PaymentMethod {
  CASH = 'CASH',
  /** Ngừng nhận mới - chỉ còn để hiển thị dữ liệu cũ. */
  E_WALLET = 'E_WALLET',
  /** Ngừng nhận mới - chỉ còn để hiển thị dữ liệu cũ. */
  CREDIT_CARD = 'CREDIT_CARD',
  /** Ngừng nhận mới - chỉ còn để hiển thị dữ liệu cũ. */
  BANK_TRANSFER = 'BANK_TRANSFER',
  QR = 'QR',
}

/** Phòng khám chỉ nhận tiền mặt tại quầy và quét mã QR (VietQR/SePay). */
export const ACCEPTED_PAYMENT_METHODS: PaymentMethod[] = [PaymentMethod.CASH, PaymentMethod.QR];

export enum InvoiceSource {
  CLINIC = 'CLINIC',
  POS = 'POS',
}

export enum InvoiceStatus {
  PENDING = 'PENDING',
  PARTIALLY_PAID = 'PARTIALLY_PAID',
  PAID = 'PAID',
  CANCELLED = 'CANCELLED',
  REFUNDED = 'REFUNDED',
}

export enum CartStatus {
  OPEN = 'OPEN',
  CHECKED_OUT = 'CHECKED_OUT',
  ABANDONED = 'ABANDONED',
}

export enum PaymentStatus {
  PENDING = 'PENDING',
  SUCCESS = 'SUCCESS',
  FAILED = 'FAILED',
  
  REFUNDED = 'REFUNDED',
}

export enum Specialization {
  GENERAL_PRACTICE = 'GENERAL_PRACTICE',
  INTERNAL_MEDICINE = 'INTERNAL_MEDICINE',
  SURGERY = 'SURGERY',
  THERIOGENOLOGY = 'THERIOGENOLOGY',
  DERMATOLOGY = 'DERMATOLOGY',
  DENTISTRY = 'DENTISTRY',
  DIAGNOSTIC_IMAGING = 'DIAGNOSTIC_IMAGING',
  NUTRITION = 'NUTRITION',
  ANESTHESIOLOGY = 'ANESTHESIOLOGY',
}

export enum AppointmentStatus {
  PENDING = 'PENDING',
  CONFIRMED = 'CONFIRMED',
  CHECKED_IN = 'CHECKED_IN',
  IN_PROGRESS = 'IN_PROGRESS',
  COMPLETED = 'COMPLETED',
  CANCELLED = 'CANCELLED',
  NO_SHOW = 'NO_SHOW',
}

export enum ItemType {
  SERVICE = 'SERVICE',
  MEDICATION = 'MEDICATION',
  LAB_TEST = 'LAB_TEST',
  
  PRODUCT = 'PRODUCT',
  
  VACCINE = 'VACCINE',
  OTHER = 'OTHER',
}

export enum LabTestStatus {
  ORDERED = 'ORDERED',
  IN_PROGRESS = 'IN_PROGRESS',
  COMPLETED = 'COMPLETED',
}

export enum LabResultFlag {
  NORMAL = 'NORMAL',
  LOW = 'LOW',
  HIGH = 'HIGH',
  CRITICAL = 'CRITICAL',
}

export const LAB_RESULT_FLAG_LABEL_VI: Record<LabResultFlag, string> = {
  [LabResultFlag.NORMAL]: 'Bình thường',
  [LabResultFlag.LOW]: 'Thấp',
  [LabResultFlag.HIGH]: 'Cao',
  [LabResultFlag.CRITICAL]: 'Nguy kịch',
};

export type VaccinationDueStatus = 'OVERDUE' | 'DUE_SOON' | 'SCHEDULED' | 'NONE';

export const VACCINATION_DUE_STATUS_LABEL_VI: Record<VaccinationDueStatus, string> = {
  OVERDUE: 'Quá hạn',
  DUE_SOON: 'Sắp đến hạn',
  SCHEDULED: 'Đã hẹn',
  NONE: 'Không nhắc lại',
};

export enum MedicalRecordStatus {
  DRAFT = 'DRAFT',
  COMPLETED = 'COMPLETED',
}

export enum DiagnosisSeverity {
  MILD = 'MILD',
  MODERATE = 'MODERATE',
  SEVERE = 'SEVERE',
  CRITICAL = 'CRITICAL',
}

export enum QueueStatus {
  WAITING = 'WAITING',
  ASSIGNED = 'ASSIGNED',
  IN_ROOM = 'IN_ROOM',
  DONE = 'DONE',
  CANCELLED = 'CANCELLED',
}

export const QUEUE_STATUS_LABEL_VI: Record<QueueStatus, string> = {
  [QueueStatus.WAITING]: 'Chờ phân bác sĩ',
  [QueueStatus.ASSIGNED]: 'Đã gán bác sĩ',
  [QueueStatus.IN_ROOM]: 'Đang trong phòng khám',
  [QueueStatus.DONE]: 'Đã khám xong',
  [QueueStatus.CANCELLED]: 'Đã hủy lượt',
};

export enum QueueSource {
  APPOINTMENT = 'APPOINTMENT',
  WALK_IN = 'WALK_IN',
}

export const QUEUE_SOURCE_LABEL_VI: Record<QueueSource, string> = {
  [QueueSource.APPOINTMENT]: 'Có đặt lịch',
  [QueueSource.WALK_IN]: 'Khách vãng lai',
};

export enum SlotStatus {
  FREE = 'FREE',
  BOOKED = 'BOOKED',
  BREAK = 'BREAK',
  OFF_SHIFT = 'OFF_SHIFT',
  
  PAST = 'PAST',
}

export enum InventoryTransactionType {
  PURCHASE = 'PURCHASE',
  SALE = 'SALE',
  DISPENSE = 'DISPENSE',
  DAMAGED = 'DAMAGED',
  EXPIRED = 'EXPIRED',
  ADJUSTMENT = 'ADJUSTMENT',
  LOSS = 'LOSS',
  RETURN = 'RETURN',
}

export const INVENTORY_TRANSACTION_TYPE_LABEL_VI: Record<InventoryTransactionType, string> = {
  [InventoryTransactionType.PURCHASE]: 'Nhập hàng',
  [InventoryTransactionType.SALE]: 'Bán lẻ',
  [InventoryTransactionType.DISPENSE]: 'Cấp thuốc theo đơn',
  [InventoryTransactionType.DAMAGED]: 'Hàng hỏng',
  [InventoryTransactionType.EXPIRED]: 'Hủy hàng hết hạn',
  [InventoryTransactionType.ADJUSTMENT]: 'Điều chỉnh kiểm kê',
  [InventoryTransactionType.LOSS]: 'Thất lạc',
  [InventoryTransactionType.RETURN]: 'Trả hàng',
};

export const MANUAL_ISSUE_TYPES: InventoryTransactionType[] = [
  InventoryTransactionType.DAMAGED,
  InventoryTransactionType.EXPIRED,
  InventoryTransactionType.LOSS,
  InventoryTransactionType.RETURN,
];

export enum PurchaseOrderStatus {
  DRAFT = 'DRAFT',
  ORDERED = 'ORDERED',
  PARTIALLY_RECEIVED = 'PARTIALLY_RECEIVED',
  RECEIVED = 'RECEIVED',
  CANCELLED = 'CANCELLED',
}

export const PURCHASE_ORDER_STATUS_LABEL_VI: Record<PurchaseOrderStatus, string> = {
  [PurchaseOrderStatus.DRAFT]: 'Nháp',
  [PurchaseOrderStatus.ORDERED]: 'Đã đặt',
  [PurchaseOrderStatus.PARTIALLY_RECEIVED]: 'Đã nhận một phần',
  [PurchaseOrderStatus.RECEIVED]: 'Đã nhận đủ',
  [PurchaseOrderStatus.CANCELLED]: 'Đã hủy',
};

export enum StockTakeStatus {
  DRAFT = 'DRAFT',
  CONFIRMED = 'CONFIRMED',
  CANCELLED = 'CANCELLED',
}

export const STOCK_TAKE_STATUS_LABEL_VI: Record<StockTakeStatus, string> = {
  [StockTakeStatus.DRAFT]: 'Đang kiểm kê',
  [StockTakeStatus.CONFIRMED]: 'Đã xác nhận',
  [StockTakeStatus.CANCELLED]: 'Đã hủy',
};

export enum MedicationRoute {
  ORAL = 'ORAL',
  INJECTION = 'INJECTION',
  TOPICAL = 'TOPICAL',
  OPHTHALMIC = 'OPHTHALMIC',
  OTIC = 'OTIC',
  OTHER = 'OTHER',
}

export const MEDICATION_ROUTE_LABEL_VI: Record<MedicationRoute, string> = {
  [MedicationRoute.ORAL]: 'Uống',
  [MedicationRoute.INJECTION]: 'Tiêm',
  [MedicationRoute.TOPICAL]: 'Bôi ngoài da',
  [MedicationRoute.OPHTHALMIC]: 'Nhỏ mắt',
  [MedicationRoute.OTIC]: 'Nhỏ tai',
  [MedicationRoute.OTHER]: 'Khác',
};

export enum PrescriptionStatus {
  PRESCRIBED = 'PRESCRIBED',
  DISPENSING = 'DISPENSING',
  DISPENSED = 'DISPENSED',
  CANCELLED = 'CANCELLED',
}

export const PRESCRIPTION_STATUS_LABEL_VI: Record<PrescriptionStatus, string> = {
  [PrescriptionStatus.PRESCRIBED]: 'Chờ cấp phát',
  [PrescriptionStatus.DISPENSING]: 'Đang soạn',
  [PrescriptionStatus.DISPENSED]: 'Đã cấp phát',
  [PrescriptionStatus.CANCELLED]: 'Đã hủy',
};

export const AUDIT_ACTION_LABEL_VI: Record<string, string> = {
  CREATE: 'Tạo mới',
  UPDATE: 'Cập nhật',
  DELETE: 'Xóa',
  LOGIN: 'Đăng nhập',
  LOGOUT: 'Đăng xuất',
  APPROVE: 'Duyệt / Xác nhận',
  CANCEL: 'Hủy',
  PAYMENT: 'Thanh toán / Hoàn tiền',
  DISPENSE: 'Cấp phát',
  STOCK_ADJUSTMENT: 'Điều chỉnh kho',
};

export const AUDIT_ENTITY_LABEL_VI: Record<string, string> = {
  User: 'Tài khoản',
  Pet: 'Thú cưng',
  Appointment: 'Lịch hẹn',
  MedicalRecord: 'Hồ sơ bệnh án',
  Prescription: 'Đơn thuốc',
  Vaccination: 'Mũi tiêm',
  LabTestOrder: 'Phiếu xét nghiệm',
  Invoice: 'Hóa đơn',
  Payment: 'Thanh toán',
  InventoryItem: 'Tồn kho',
  StockTake: 'Phiếu kiểm kê',
  RolePermission: 'Phân quyền',
};
