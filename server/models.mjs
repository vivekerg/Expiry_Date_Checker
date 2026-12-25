import mongoose from 'mongoose';

const imageMetaSchema = new mongoose.Schema(
  {
    originalBytes: Number,
    compressedBytes: Number,
    mimeType: String,
  },
  { _id: false },
);

const productSchema = new mongoose.Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    userId: { type: String, required: true, default: 'default', index: true },
    name: { type: String, required: true, trim: true, maxlength: 80 },
    brandNotes: { type: String, trim: true, maxlength: 240 },
    category: {
      type: String,
      required: true,
      enum: ['Groceries', 'Dairy', 'Medicines', 'Cosmetics', 'Pantry', 'Other'],
    },
    quantity: { type: Number, required: true, min: 0.001, max: 9999 },
    unit: { type: String, required: true, trim: true, maxlength: 20 },
    purchaseDate: { type: String },
    expiryDate: { type: String, required: true, index: true },
    storageLocation: {
      type: String,
      required: true,
      enum: ['Fridge', 'Freezer', 'Pantry', 'Cabinet'],
    },
    reminderOffsets: { type: [Number], default: [7, 3, 1] },
    imageUrl: { type: String },
    imageMeta: { type: imageMetaSchema },
    barcode: { type: String, trim: true, maxlength: 48 },
    snoozedUntil: { type: String },
    status: { type: String, enum: ['active', 'consumed'], default: 'active', index: true },
    consumedAt: { type: String },
    createdAt: { type: String, required: true },
    updatedAt: { type: String, required: true },
  },
  { versionKey: false, collection: 'products' },
);

productSchema.index({ userId: 1, status: 1, expiryDate: 1 });

const notificationSchema = new mongoose.Schema(
  {
    id: { type: String, required: true, unique: true },
    userId: { type: String, required: true, default: 'default', index: true },
    dedupeKey: { type: String, required: true, unique: true },
    productId: { type: String, required: true, index: true },
    productName: { type: String, required: true },
    category: { type: String, required: true },
    expiryDate: { type: String, required: true },
    offsetDays: { type: Number, required: true },
    daysRemainingAtTrigger: { type: Number, required: true },
    title: { type: String, required: true },
    message: { type: String, required: true },
    urgency: { type: String, enum: ['soon', 'critical', 'expired'], required: true },
    triggeredAt: { type: String, required: true, index: true },
    read: { type: Boolean, default: false, index: true },
    pushSent: { type: Boolean, default: false },
  },
  { versionKey: false, collection: 'notifications' },
);

const settingsSchema = new mongoose.Schema(
  {
    userId: { type: String, required: true, unique: true, default: 'default' },
    defaultReminderOffsets: { type: [Number], default: [7, 3, 1] },
    includeExpiryDayAlert: { type: Boolean, default: true },
    quietHoursEnabled: { type: Boolean, default: true },
    quietHoursStart: { type: String, default: '22:00' },
    quietHoursEnd: { type: String, default: '07:30' },
    dateFormat: {
      type: String,
      enum: ['YYYY-MM-DD', 'DD/MM/YYYY', 'MM/DD/YYYY', 'MMM D, YYYY'],
      default: 'MMM D, YYYY',
    },
    browserNotificationsEnabled: { type: Boolean, default: false },
    emailDigestEnabled: { type: Boolean, default: false },
    emailDigestAddress: { type: String, default: '' },
    emailDigestTime: { type: String, default: '08:00' },
    updatedAt: { type: String },
  },
  { versionKey: false, collection: 'settings' },
);

export const ProductModel =
  mongoose.models.Product || mongoose.model('Product', productSchema);
export const NotificationModel =
  mongoose.models.Notification || mongoose.model('Notification', notificationSchema);
export const SettingsModel =
  mongoose.models.Settings || mongoose.model('Settings', settingsSchema);
