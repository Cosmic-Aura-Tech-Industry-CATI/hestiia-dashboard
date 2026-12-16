export type UserRole = 'ADMIN' | 'STAFF' | 'SUPERADMIN' | 'MANAGER' | 'superadmin' | 'manager' | 'staff' | 'admin';
export type UserStatus = 'ACTIVE' | 'INACTIVE';

export interface AdminUser {
  id: string;
  _id?: string;
  name: string;
  email: string;
  username: string;
  role: UserRole;
  status?: UserStatus;
  active?: boolean;
  tokenVersion?: number;
  lastLogin?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface FoodCategory {
  id: string;
  _id?: string;
  name: string;
  slug?: string;
  description: string;
  displayOrder: number;
  isActive: boolean;
  itemCount?: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface FoodItem {
  id: string;
  name: string;
  slug: string;
  category: string;
  description: string;
  fullDescription: string;
  price?: number;
  fullPrice?: number;
  halfPrice?: number;
  compareAtPrice?: number;
  image: string;
  isVeg: boolean;
  isSignature?: boolean;
  spiceLevel: 1 | 2 | 3;
  preparationTime: string;
  ingredients: string[];
  chefNote?: string;
  available: boolean;
  displayOrder?: number;
  createdAt: string;
  updatedAt: string;
}

export interface OrderItem {
  dishId: string;
  name: string;
  price: number;
  quantity: number;
  total: number;
  image?: string;
}

export interface OrderStatusHistoryItem {
  status: string;
  timestamp: string;
  actor: string;
  note?: string;
}

export interface Order {
  id: string;
  orderNumber: string;
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  deliveryAddress?: string;
  fulfillmentType: 'dine-in' | 'pickup' | 'delivery';
  items: OrderItem[];
  subtotal: number;
  subtotalInPaise?: number;
  taxAmount: number;
  taxInPaise?: number;
  deliveryCharge: number;
  deliveryInPaise?: number;
  discountAmount: number;
  discountInPaise?: number;
  grandTotal: number;
  grandTotalInPaise?: number;
  paymentMethod: 'online' | 'cod' | 'upi';
  paymentStatus: 'pending' | 'authorized' | 'paid' | 'failed' | 'refunded' | 'awaiting_verification';
  orderStatus: 'pending' | 'confirmed' | 'preparing' | 'ready_for_pickup' | 'out_for_delivery' | 'completed' | 'cancelled';
  cancellationReason?: string;
  cancelledAt?: string;
  cancelledBy?: string;
  idempotencyKey?: string;
  notes?: string;
  statusHistory: OrderStatusHistoryItem[];
  invoiceNumber: string;
  createdAt: string;
  updatedAt: string;
}

export interface Customer {
  id: string;
  _id?: string;
  name: string;
  phone: string;
  email?: string;
  address?: string;
  notes?: string;
  totalOrders: number;
  totalSpent: number;
  lastOrderDate?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface CustomerStatsSummary {
  totalCustomers: number;
  repeatCustomers: number;
  newCustomers: number;
  totalRevenueFromCustomers: number;
  averageSpendPerCustomer: number;
  totalOrdersPlaced: number;
}

export interface Payment {
  id: string;
  _id?: string;
  paymentReference: string;
  orderId: string;
  orderNumber: string;
  amount: number;
  paymentMethod: 'online' | 'cod' | 'upi';
  paymentStatus: 'pending' | 'authorized' | 'paid' | 'failed' | 'refunded' | 'awaiting_verification';
  transactionDate: string;
  gatewayTransactionReference?: string;
  upiUtr?: string;
  upiSubmittedAt?: string;
  upiVerifiedAt?: string;
  upiVerifiedBy?: string;
  refundReference?: string;
  refundAmount?: number;
  refundReason?: string;
  refundedAt?: string;
  collectedBy?: string;
}

export interface PaymentReconciliationReport {
  totalOrders: number;
  totalOrderValue: number;
  totalPaidAmount: number;
  onlineCapturedCount?: number;
  onlineCapturedAmount?: number;
  codCollectedCount?: number;
  codCollectedAmount?: number;
  upiVerifiedCount?: number;
  upiVerifiedAmount?: number;
  pendingUpiCount?: number;
  pendingUpiAmount?: number;
  refundedCount?: number;
  refundedAmount?: number;
  discrepancyAmount?: number;
  [key: string]: any;
}

export interface Invoice {
  id: string;
  invoiceNumber: string;
  orderId: string;
  orderNumber: string;
  customerName: string;
  customerPhone: string;
  customerAddress?: string;
  items: OrderItem[];
  subtotal: number;
  taxAmount: number;
  deliveryCharge: number;
  discountAmount: number;
  grandTotal: number;
  paymentMethod: string;
  paymentStatus: string;
  issuedAt: string;
}

export interface TableBooking {
  id: string;
  _id?: string;
  bookingRef?: string;
  customerName: string;
  phone: string;
  email?: string;
  date: string;
  time: string;
  guests: string;
  occasion: string;
  specialRequests?: string;
  status: 'new' | 'contacted' | 'confirmed' | 'rescheduled' | 'rejected' | 'completed' | 'cancelled';
  allocatedTable?: string;
  confirmedAt?: string;
  confirmationMethod?: 'on-screen' | 'whatsapp' | 'call';
  holdPolicy?: string;
  staffNotes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface PartyInquiry {
  id: string;
  _id?: string;
  customerName: string;
  phone: string;
  email?: string;
  eventType: 'birthday' | 'anniversary' | 'corporate' | 'family_gathering' | 'other';
  preferredDate: string;
  guestCount: number;
  budgetRange?: string;
  specialRequirements?: string;
  status: 'new' | 'contacted' | 'quoted' | 'confirmed' | 'cancelled';
  staffNotes?: string;
  followUpDate?: string;
  createdAt: string;
  updatedAt: string;
}

export interface Promotion {
  id: string;
  _id?: string;
  title: string;
  subtitle: string;
  price: number;
  originalPrice: number;
  serves: string;
  badge: string;
  items: string[];
  image: string;
  startDate?: string;
  endDate?: string;
  isActive: boolean;
  displayOrder: number;
  createdAt?: string;
  updatedAt?: string;
}

export type MediaSource = 'official' | 'customer';
export type ModerationStatus = 'pending' | 'approved' | 'rejected' | 'removed';
export type PublicationStatus = 'draft' | 'published' | 'archived';
export type MediaVisibility = 'public' | 'private';

export interface GallerySection {
  id: string;
  _id?: string;
  name: string;
  description?: string;
  slug: string;
  displayOrder: number;
  isActive: boolean;
  isPublic: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface GalleryMedia {
  id: string;
  _id?: string;
  title?: string;
  caption?: string;
  description?: string;
  altText?: string;
  imageUrl: string;
  publicId: string;
  storageProvider: 'cloudinary' | 'local';
  mimeType: string;
  fileSize?: number;
  width?: number;
  height?: number;
  format?: string;
  uploaderType: 'admin' | 'customer';
  uploadedByAdmin?: string;
  sectionId?: string;
  mediaSource: MediaSource;
  moderationStatus: ModerationStatus;
  publicationStatus: PublicationStatus;
  visibility: MediaVisibility;
  displayOrder: number;
  rejectionReason?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface MediaModerationRecord {
  id: string;
  _id?: string;
  mediaId: string;
  reviewedBy: string;
  action: 'approved' | 'rejected' | 'removed';
  reason?: string;
  reviewedAt: string;
}

export interface ReviewItem {
  id: string;
  _id?: string;
  customerName: string;
  rating: number;
  comment: string;
  dishName?: string;
  source: 'website' | 'google' | 'direct';
  isApproved: boolean;
  staffReply?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface RestaurantSettings {
  restaurantName: string;
  tagline: string;
  eyebrow: string;
  description: string;
  address: string;
  phone: string;
  whatsapp: string;
  email: string;
  openingHours: string;
  timezone: string;
  currency: string;
  currencySymbol: string;
  taxRatePercent: number;
  deliveryFee: number;
  minOrderValue: number;
  orderAcceptanceEnabled: boolean;
  tableReservationEnabled: boolean;
  scheduledClosureEnabled?: boolean;
  scheduledClosureDate?: string;
  scheduledClosureReason?: string;
  invoicePrefix: string;
  gstin?: string;
  zomatoRating: string;
  socialInstagram: string;
  socialFacebook: string;
}

export * from './analytics';

export interface AuditLogEntry {
  id: string;
  _id?: string;
  action: string;
  user: string;
  details: string;
  ip?: string;
  timestamp: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface AuditStats {
  totalLogs: number;
  uniqueUsersCount: number;
  actionBreakdown: Record<string, number>;
  recentActions: AuditLogEntry[];
}

export interface AuditLogQuery {
  page?: number;
  limit?: number;
  search?: string;
  action?: string;
  user?: string;
  startDate?: string;
  endDate?: string;
}

export type OfferDiscountType = 'percentage' | 'fixed' | 'free_shipping';
export type OfferFulfillmentType = 'delivery' | 'dine-in' | 'pickup';

export interface Offer {
  id: string;
  _id?: string;
  code: string;
  title: string;
  description?: string;
  discountType: OfferDiscountType;
  discountValue: number;
  maxDiscountAmount?: number;
  minOrderValue: number;
  startDate?: string;
  endDate?: string;
  usageLimit?: number;
  usedCount: number;
  perUserLimit: number;
  applicableFulfillment: OfferFulfillmentType[];
  displayOnBanner: boolean;
  bannerText?: string;
  isActive: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface OfferCounts {
  total: number;
  active: number;
  inactive: number;
}

export interface OfferValidationResult {
  success?: boolean;
  valid: boolean;
  code: string;
  discountType: OfferDiscountType;
  discountValue: number;
  discountPaise: number;
  discountAmount: number;
  message: string;
  offer?: Partial<Offer>;
}

export interface ProcessedUploadResult {
  success?: boolean;
  url: string;
  filename: string;
  size: number;
  provider: 'cloudinary' | 'local';
  publicId?: string;
  format?: string;
  width?: number;
  height?: number;
  mimeType?: string;
  originalName?: string;
  message?: string;
}

export interface MultipleUploadResult {
  success: boolean;
  count: number;
  files: ProcessedUploadResult[];
  message?: string;
}

export interface UploadStorageStats {
  success?: boolean;
  provider: 'cloudinary' | 'local' | 'hybrid';
  isCloudinaryConfigured: boolean;
  localFileCount: number;
  localTotalBytes: number;
  localTotalMegabytes: number;
  uploadsDirectory: string;
  allowedMimeTypes: string[];
  maxFileSizeBytes: number;
  maxFileSizeMB: number;
}

export interface DeleteUploadResult {
  success?: boolean;
  deleted: boolean;
  filename: string;
  provider: 'cloudinary' | 'local' | 'both';
  message: string;
}

export interface TaxReportResponse {
  success?: boolean;
  period: string;
  startDate: string;
  endDate: string;
  grossSales: number;
  exemptOrDiscount: number;
  taxableSales: number;
  cgstAmount: number;
  sgstAmount: number;
  totalGst: number;
  paidOrdersCount: number;
}

export interface ReportsModuleStatus {
  success?: boolean;
  module: string;
  status: string;
  database: string;
  timestamp: string;
}

export type NotificationChannel = 'in_app' | 'email' | 'sms' | 'push';
export type NotificationRecipientType = 'customer' | 'staff' | 'admin';

export interface NotificationItem {
  id: string;
  _id?: string;
  recipientType: NotificationRecipientType;
  recipientId?: string;
  title: string;
  message: string;
  channel: NotificationChannel;
  isRead: boolean;
  readAt?: string;
  metadata?: Record<string, any>;
  createdAt?: string;
  updatedAt?: string;
}

export interface CreateNotificationDTO {
  recipientType?: NotificationRecipientType;
  recipientId?: string;
  title: string;
  message: string;
  channel?: NotificationChannel;
  metadata?: Record<string, any>;
}

export interface NotificationQuery {
  recipientId?: string;
  recipientType?: NotificationRecipientType;
  isRead?: boolean | string;
  channel?: NotificationChannel;
  limit?: number;
  skip?: number;
}

export type ContactStatus = 'new' | 'in_progress' | 'responded' | 'archived';

export type ContactSubject =
  | 'general'
  | 'feedback'
  | 'complaint'
  | 'catering'
  | 'events'
  | 'partnership'
  | 'careers'
  | 'other';

export interface ContactInquiry {
  id: string;
  _id?: string;
  name: string;
  email: string;
  phone?: string;
  subject: string;
  message: string;
  status: ContactStatus;
  responseNotes?: string;
  respondedAt?: string;
  respondedBy?: string;
  ipAddress?: string;
  userAgent?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface ContactStats {
  total: number;
  new: number;
  in_progress: number;
  responded: number;
  archived: number;
  recentWeekCount: number;
}

export type DeliveryTrackingStatus =
  | 'unassigned'
  | 'assigned'
  | 'picked_up'
  | 'on_the_way'
  | 'delivered'
  | 'failed'
  | 'cancelled';

export interface DeliveryLocation {
  lat: number;
  lng: number;
  updatedAt?: string;
}

export interface DeliveryZone {
  id: string;
  name: string;
  pincodes: string[];
  minOrderValue: number;
  deliveryFee: number;
  estimatedMinutes: number;
  isActive: boolean;
}

export interface DeliveryRider {
  id: string;
  _id?: string;
  name: string;
  phone: string;
  vehicleNumber?: string;
  isActive?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface DeliveryAssignment {
  id: string;
  _id?: string;
  orderNumber: string;
  riderName: string;
  riderPhone: string;
  vehicleNumber?: string;
  trackingStatus: DeliveryTrackingStatus;
  currentLocation?: DeliveryLocation;
  destinationAddress: string;
  customerName: string;
  customerPhone: string;
  estimatedArrival?: string;
  deliveredAt?: string;
  deliveryNotes?: string;
  otp?: string;
  assignedBy?: string;
  createdAt?: string;
  updatedAt?: string;
}

export type EventStatus = 'draft' | 'published' | 'archived';

export interface EventServiceItem {
  name: string;
  description?: string;
}

export interface EventMediaItem {
  id: string;
  _id?: string;
  event_id: string;
  image_url: string;
  public_id: string;
  is_cover: boolean;
  display_order: number;
  caption?: string;
  createdAt?: string;
}

export interface AdminEvent {
  id: string;
  _id?: string;
  event_name: string;
  description: string;
  event_date: string;
  attendee_count: number;
  services_provided: EventServiceItem[];
  location?: string;
  status: EventStatus;
  cover_image?: string;
  media?: EventMediaItem[];
  created_by?: string;
  createdAt?: string;
  updatedAt?: string;
}

export type EventInquiryStatus = 'pending' | 'contacted' | 'confirmed' | 'rejected' | 'completed';

export interface EventInquiry {
  id: string;
  _id?: string;
  customer_name: string;
  email?: string;
  phone: string;
  event_type: string;
  preferred_date: string;
  expected_attendees: number;
  requirements?: string;
  message?: string;
  status: EventInquiryStatus;
  admin_notes?: string;
  booking_id?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export type LoyaltyTier = 'bronze' | 'silver' | 'gold' | 'platinum';

export type LoyaltyTransactionType =
  | 'earn'
  | 'redeem'
  | 'bonus'
  | 'tier_upgrade'
  | 'expire'
  | 'adjustment';

export interface LoyaltyTierBenefit {
  tier: LoyaltyTier;
  minPoints: number;
  multiplier: number;
  discountPercent: number;
  perks: string[];
}

export interface LoyaltyAccount {
  id?: string;
  _id?: string;
  customerId?: string;
  phone: string;
  customerName?: string;
  email?: string;
  tier: LoyaltyTier;
  currentPoints: number;
  lifetimePointsEarned: number;
  lifetimePointsRedeemed: number;
  referralCode: string;
  referredBy?: string;
  tierExpiresAt?: string;
  isActive: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface LoyaltyTransaction {
  id?: string;
  _id?: string;
  loyaltyAccountId?: string;
  phone: string;
  orderNumber?: string;
  type: LoyaltyTransactionType;
  points: number;
  balanceAfter: number;
  description: string;
  performedBy?: string;
  createdAt?: string;
}

export interface LoyaltyProfileResponse {
  success?: boolean;
  account: LoyaltyAccount;
  tierInfo: {
    currentTier: LoyaltyTier;
    benefits: LoyaltyTierBenefit;
    nextTier: LoyaltyTier | null;
    pointsNeededForNextTier: number;
    cashValueInRupees: number;
  };
  transactions: LoyaltyTransaction[];
}

export interface LoyaltyStats {
  totalEnrolled: number;
  tierBreakdown: Record<LoyaltyTier, number>;
  totalPointsIssued: number;
  totalPointsRedeemed: number;
  topLoyalMembers: LoyaltyAccount[];
}

export type PricingRuleType = 'tax' | 'surge' | 'happy_hour' | 'packaging' | 'service_charge';

export interface PricingRule {
  id: string;
  _id?: string;
  name: string;
  ruleType: PricingRuleType;
  description?: string;
  rate: number;
  isPercentage: boolean;
  applicableFulfillment: ('delivery' | 'dine-in' | 'pickup')[];
  minOrderValue?: number;
  timeWindow?: {
    startHour: number;
    endHour: number;
    daysOfWeek: number[];
  };
  isActive: boolean;
  priority: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface BillQuoteBreakdown {
  subtotal: number;
  packagingCharge: number;
  deliveryFee: number;
  discount: number;
  appliedCoupon?: string;
  taxableAmount: number;
  cgst: number;
  sgst: number;
  totalTax: number;
  serviceCharge: number;
  roundOff: number;
  grandTotal: number;
  currency: string;
  currencySymbol: string;
  itemCount: number;
}

export type StaffRole =
  | 'chef'
  | 'sous_chef'
  | 'cook'
  | 'waiter'
  | 'captain'
  | 'bartender'
  | 'cashier'
  | 'manager'
  | 'delivery'
  | 'staff';

export type StaffDepartment = 'kitchen' | 'front_of_house' | 'logistics' | 'management';
export type StaffStatus = 'active' | 'on_leave' | 'terminated' | 'inactive';
export type ShiftType = 'morning' | 'evening' | 'night' | 'full_day';
export type ShiftStatus = 'active' | 'completed' | 'cancelled';

export interface StaffMember {
  id: string;
  _id?: string;
  employeeId: string;
  name: string;
  email: string;
  phone: string;
  role: StaffRole;
  department: StaffDepartment;
  branchId: string;
  status: StaffStatus;
  joiningDate: string;
  emergencyContact?: string;
  hourlyRate?: number;
  notes?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface StaffShift {
  id: string;
  _id?: string;
  shiftNumber: string;
  staffId: string;
  staffName: string;
  staffRole: StaffRole;
  department: StaffDepartment;
  branchId: string;
  shiftType: ShiftType;
  startTime: string;
  endTime?: string;
  breakDurationMinutes: number;
  status: ShiftStatus;
  clockInNotes?: string;
  clockOutNotes?: string;
  totalHours?: number;
}

export interface KitchenKDSTicket {
  id: string;
  orderNumber: string;
  orderStatus: string;
  fulfillmentType: string;
  customerName: string;
  customerPhone: string;
  deliveryAddress?: string;
  notes?: string;
  items: Array<{
    dishId: string;
    name: string;
    quantity: number;
    price: number;
    itemNotes?: string;
  }>;
  itemCount: number;
  elapsedMinutes: number;
  isDelayed: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface KitchenStats {
  confirmedCount?: number;
  preparingCount?: number;
  delayedCount?: number;
  delayedTicketsCount?: number;
  totalActiveTickets?: number;
  [key: string]: any;
}

export type TableStatus = 'available' | 'reserved' | 'occupied' | 'cleaning' | 'maintenance';
export type TableShape = 'square' | 'round' | 'rectangular' | 'booth';

export interface DiningTable {
  id: string;
  _id?: string;
  tableNumber: string;
  zone: string;
  capacity: number;
  status: TableStatus;
  shape?: TableShape;
  qrCodeUrl?: string;
  branchId?: string;
  description?: string;
  isActive: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface TableStats {
  totalTables: number;
  availableTables: number;
  reservedTables: number;
  occupiedTables: number;
  cleaningTables: number;
  maintenanceTables: number;
  totalSeats: number;
  occupancyPercentage: number;
}

export interface TableZoneSummary {
  zone: string;
  tableCount: number;
  totalCapacity: number;
  availableTables: number;
}

export interface TaxRateConfig {
  cgstPercent: number;
  sgstPercent: number;
  igstPercent: number;
  totalTaxPercent: number;
  sacCode: string;
  gstin: string;
  legalName: string;
  tradeName: string;
  stateCode: string;
  stateName: string;
}

export interface TaxCalculationResult {
  taxableAmount: number;
  cgst: number;
  sgst: number;
  igst: number;
  totalTax: number;
  effectiveRatePercent: number;
  sacCode: string;
  isInterstate: boolean;
  components: Array<{
    name: string;
    ratePercent: number;
    taxableAmount: number;
    taxAmount: number;
  }>;
}

export interface Gstr3bSummary {
  period: string;
  taxPeriodMonth: string;
  gstin: string;
  legalName: string;
  stateCode: string;
  outwardTaxableSupplies: number;
  cgstPayable: number;
  sgstPayable: number;
  totalTaxPayable: number;
  exemptOrDiscounts: number;
  orderCount: number;
  generatedAt: string;
}






