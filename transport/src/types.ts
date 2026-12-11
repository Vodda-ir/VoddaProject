export type ScreenId =
  | 'portal-select'
  | 'login'
  | 'admin-login'
  | 'dashboard'
  | 'orders'
  | 'order-tracking'
  | 'notifications'
  | 'support'
  | 'profile'
  | 'not-found'
  | 'admin-dashboard'
  | 'admin-orders'
  | 'admin-order-detail'
  | 'admin-order-new'
  | 'admin-shipments'
  | 'admin-users'
  | 'admin-reports'
  | 'admin-settings';

export type UserRole = 'customer' | 'admin' | 'sales' | 'dubai_agent' | 'transport_operator';

export type CustomsStatus = 'green' | 'yellow' | 'red';

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: UserRole;
  roleLabel: string;
  baleConnected: boolean;
  avatarUrl?: string;
}

export interface StageLog {
  stage: number;
  title: string;
  actor: string;
  date: string;
  note?: string;
}

export interface OrderDocument {
  id: string;
  title: string;
  type: string;
  uploadedAt: string;
  fileSize: string;
  hasFile?: boolean;
  mimeType?: string;
}

export interface OrderPayment {
  id: string;
  title: string;
  amount: string;
  date: string;
  status: 'paid' | 'pending';
}

export interface VehicleTechnicalSpecs {
  source: 'fueleconomy' | 'nhtsa' | 'manual';
  vehicleId?: string;
  make: string;
  model: string;
  year: string;
  trim?: string;
  bodyClass?: string;
  engine?: string;
  cylinders?: string;
  displacementL?: string;
  horsepower?: string;
  transmission?: string;
  driveType?: string;
  fuelType?: string;
  cityMpg?: string;
  highwayMpg?: string;
  combinedMpg?: string;
  co2Gpm?: string;
  doors?: string;
  plantCountry?: string;
  manufacturer?: string;
  forcedInduction?: string;
}

export interface VehicleOrder {
  id: string; // e.g. ORD-1403-0042
  vehicleModel: string;
  vehicleColor: string;
  vin: string;
  chassisCode?: string; // ۶ رقم آخر شمارهٔ شاسی — کلید ورود و رهگیری مشتری
  customerName: string;
  customerEmail: string;
  customerAvatarUrl?: string;
  origin: string;
  destination: string;
  currentStage: number; // 1..6
  customsStatus: CustomsStatus;
  customsCode: string;
  billOfLading: string;
  invoiceAmount: string;
  createdAt: string;
  updatedAt: string;
  dayOfAzar: string;
  imageUrl?: string;
  vehicleSpecs?: VehicleTechnicalSpecs;
  stageLogs: StageLog[];
  documents: OrderDocument[];
  payments: OrderPayment[];
}

export type NotificationChannel = 'sms' | 'bale' | 'email';

export interface AppNotification {
  id: string;
  channel: NotificationChannel;
  title: string;
  message: string;
  orderId?: string;
  timestamp: string;
  read: boolean;
}

export interface SupportTicket {
  id: string;
  subject: string;
  category: string;
  description: string;
  response?: string;
  status: 'pending' | 'answered' | 'closed';
  createdAt: string;
}

export interface ShipmentItem {
  id: string;
  trackingCode: string;
  type: 'sea' | 'domestic';
  route: string;
  orderId: string;
  status: 'customs' | 'in_transit' | 'delivered';
  date: string;
}

export interface SystemUser {
  id: string;
  name: string;
  subtitle: string;
  email: string;
  phone: string;
  role: UserRole;
  roleLabel: string;
  ordersCount: number;
  hasPassword: boolean;
  avatarUrl?: string;
}

export interface SystemSettings {
  customsTemplate: string;
  baleTemplate: string;
  smsTemplate: string;
  eplAutoSync: boolean;
  baleBotConnected: boolean;
  smsCountSent: number;
}

export interface AuditActivity {
  id: string;
  orderId: string;
  title: string;
  subtitle: string;
  date: string;
  tone: 'warning' | 'primary' | 'success';
}

export interface AdminDashboardStats {
  totalOrders: number;
  activeOrders: number;
  customsPending: number;
  delayedAlerts: number;
  deliveredOrders: number;
  stageCounts: Record<number, number>;
  customsCounts: {
    green: number;
    yellow: number;
    red: number;
    greenPct: number;
    yellowPct: number;
    redPct: number;
  };
  shipmentCounts: {
    total: number;
    customs: number;
    inTransit: number;
    delivered: number;
  };
  userCounts: {
    total: number;
    customers: number;
    staff: number;
  };
  onTimeRatePct: number;
}

export interface ReportSummary {
  fromDate: string;
  toDate: string;
  totalOrders: number;
  customsDelayCount: number;
  deliveredCount: number;
  avgCustomsDays: number;
  onTimeRatePct: number;
  dubaiStageCompletionPct: number;
  customsClearancePct: number;
  domesticTransitPct: number;
  filteredOrdersCount: number;
}
