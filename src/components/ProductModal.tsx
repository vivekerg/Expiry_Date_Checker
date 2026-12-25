import { useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  Camera,
  Loader2,
  Package,
  Plus,
  ScanBarcode,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  PRODUCT_CATEGORIES,
  QUANTITY_UNITS,
  STORAGE_LOCATIONS,
  type Product,
  type ProductCategory,
  type ProductInput,
  type StorageLocation,
} from '../types/product';
import { productInputSchema, validateImageFile } from '../schemas/productSchema';
import { addDaysToDateKey, formatBytes, toLocalDateKey } from '../utils/dateUtils';
import { compressImageFile } from '../utils/imageCompressor';
import { isCameraBarcodeSupported, lookupDemoBarcode } from '../services/barcodeService';
import { extractExpiryDateFromImage } from '../services/ocrService';
import { normalizeReminderOffsets } from '../utils/reminderEngine';

interface ProductModalProps {
  open: boolean;
  editingProduct: Product | null;
  defaultOffsets: number[];
  includeExpiryDayDefault: boolean;
  onClose: () => void;
  onSubmit: (input: ProductInput, editingId?: string) => Promise<void>;
}

const PRESET_OFFSETS = [14, 7, 3, 1, 0];

export function ProductModal({
  open,
  editingProduct,
  defaultOffsets,
  includeExpiryDayDefault,
  onClose,
  onSubmit,
}: ProductModalProps) {
  const [name, setName] = useState(() => editingProduct?.name ?? '');
  const [brandNotes, setBrandNotes] = useState(() => editingProduct?.brandNotes ?? '');
  const [category, setCategory] = useState<ProductCategory>(
    () => editingProduct?.category ?? 'Groceries',
  );
  const [quantity, setQuantity] = useState<string>(() =>
    editingProduct ? String(editingProduct.quantity) : '1',
  );
  const [unit, setUnit] = useState<string>(() => editingProduct?.unit ?? 'pcs');
  const [purchaseDate, setPurchaseDate] = useState<string>(
    () => editingProduct?.purchaseDate ?? toLocalDateKey(),
  );
  const [expiryDate, setExpiryDate] = useState<string>(
    () => editingProduct?.expiryDate ?? addDaysToDateKey(new Date(), 7),
  );
  const [storageLocation, setStorageLocation] = useState<StorageLocation>(
    () => editingProduct?.storageLocation ?? 'Fridge',
  );
  const [reminderOffsets, setReminderOffsets] = useState<number[]>(() =>
    editingProduct
      ? normalizeReminderOffsets(editingProduct.reminderOffsets)
      : normalizeReminderOffsets(defaultOffsets, includeExpiryDayDefault),
  );
  const [customOffsetInput, setCustomOffsetInput] = useState<string>('');
  const [barcode, setBarcode] = useState<string>(() => editingProduct?.barcode ?? '');
  const [barcodeNote, setBarcodeNote] = useState<string>('');
  const [imageUrl, setImageUrl] = useState<string | undefined>(() => editingProduct?.imageUrl);
  const [imageMeta, setImageMeta] = useState<ProductInput['imageMeta']>(
    () => editingProduct?.imageMeta,
  );
  const [imageFilename, setImageFilename] = useState<string | undefined>(undefined);
  const [compressing, setCompressing] = useState(false);
  const [ocrLoading, setOcrLoading] = useState(false);
  const [ocrNote, setOcrNote] = useState<string>('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);

  if (!open) return null;

  const toggleOffset = (val: number) => {
    setReminderOffsets((prev) =>
      prev.includes(val)
        ? prev.filter((d) => d !== val)
        : normalizeReminderOffsets([...prev, val]),
    );
  };

  const addCustomOffset = () => {
    const parsed = Number(customOffsetInput);
    if (!Number.isInteger(parsed) || parsed < 0 || parsed > 365) {
      setErrors((prev) => ({ ...prev, reminderOffsets: 'Enter a whole number from 0 to 365.' }));
      return;
    }
    setErrors((prev) => {
      const next = { ...prev };
      delete next.reminderOffsets;
      return next;
    });
    setReminderOffsets((prev) => normalizeReminderOffsets([...prev, parsed]));
    setCustomOffsetInput('');
  };

  const handleImageSelected = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const validation = validateImageFile(file);
    if (!validation.valid) {
      setErrors((prev) => ({ ...prev, image: validation.error ?? 'Invalid image file.' }));
      return;
    }

    setErrors((prev) => {
      const next = { ...prev };
      delete next.image;
      return next;
    });
    setCompressing(true);
    setOcrNote('');

    try {
      const result = await compressImageFile(file, { maxDimension: 640, quality: 0.78 });
      setImageUrl(result.dataUrl);
      setImageFilename(file.name);
      setImageMeta({
        originalBytes: result.originalBytes,
        compressedBytes: result.compressedBytes,
        mimeType: result.mimeType,
      });
    } catch {
      setErrors((prev) => ({
        ...prev,
        image: 'Could not process that image. Please try another photo.',
      }));
    } finally {
      setCompressing(false);
    }
  };

  const handleRunOcrAssist = async () => {
    if (!imageUrl) {
      setOcrNote('Upload or capture a product photo first to run date assist.');
      return;
    }
    setOcrLoading(true);
    setOcrNote('');
    try {
      const res = await extractExpiryDateFromImage(imageUrl, imageFilename);
      if (res.detectedDate) {
        setExpiryDate(res.detectedDate);
        setOcrNote(
          `Detected "${res.rawText}" (${Math.round(res.confidence * 100)}% confidence). ${res.note}`,
        );
      } else {
        setOcrNote('No date found. Please enter the printed expiry date manually.');
      }
    } finally {
      setOcrLoading(false);
    }
  };

  const handleBarcodeLookup = () => {
    const trimmed = barcode.trim();
    if (!trimmed) {
      setBarcodeNote(
        isCameraBarcodeSupported()
          ? 'Camera BarcodeDetector is available on this device, or type a code manually (try 8901234567890).'
          : 'Camera scanning unavailable here — enter a barcode manually (demo code: 8901234567890).',
      );
      return;
    }
    const found = lookupDemoBarcode(trimmed);
    if (found) {
      if (!name.trim()) setName(found.name);
      if (!brandNotes.trim()) setBrandNotes(found.brandNotes);
      setCategory(found.category);
      setStorageLocation(found.storageLocation);
      setUnit(found.unit);
      setBarcodeNote(`Matched demo catalog: "${found.name}". Verify expiry date on the label.`);
    } else {
      setBarcodeNote(
        `Saved barcode "${trimmed}". Not in offline demo catalog — wire Open Food Facts API for live lookup.`,
      );
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const parsed = productInputSchema.safeParse({
      name,
      brandNotes: brandNotes.trim() || undefined,
      category,
      quantity: Number(quantity),
      unit,
      purchaseDate: purchaseDate.trim() || undefined,
      expiryDate,
      storageLocation,
      reminderOffsets,
      imageUrl,
      imageMeta,
      barcode: barcode.trim() || undefined,
    });

    if (!parsed.success) {
      const nextErrors: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? 'form');
        if (!nextErrors[key]) nextErrors[key] = issue.message;
      }
      setErrors(nextErrors);
      return;
    }

    setErrors({});
    setSubmitting(true);
    try {
      await onSubmit(parsed.data, editingProduct?.id);
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  const allChipOffsets = Array.from(new Set([...PRESET_OFFSETS, ...reminderOffsets])).sort(
    (a, b) => b - a,
  );

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="product-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-panel">
        <div className="modal-header">
          <h2 id="product-modal-title" className="modal-title">
            {editingProduct ? 'Edit Product' : 'Add Market Product'}
          </h2>
          <button
            type="button"
            className="icon-btn"
            onClick={onClose}
            aria-label="Close product form"
          >
            <X size={16} />
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate style={{ display: 'contents' }}>
          <div className="modal-body">
            {/* Photo Upload + Client Compression + OCR Hook */}
            <div className="field">
              <span className="field-label">
                Product Photo
                <span className="field-hint">Auto-compressed · JPEG, PNG, WebP ≤ 8 MB</span>
              </span>
              <div className="photo-uploader">
                <div className="photo-preview">
                  {compressing ? (
                    <Loader2 size={20} className="spin" />
                  ) : imageUrl ? (
                    <img src={imageUrl} alt="Product preview" />
                  ) : (
                    <Package size={24} />
                  )}
                </div>
                <div className="photo-controls">
                  <div className="photo-btn-row">
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => fileInputRef.current?.click()}
                    >
                      <Upload size={13} />
                      Upload
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => cameraInputRef.current?.click()}
                    >
                      <Camera size={13} />
                      Camera
                    </button>
                    <button
                      id="ocr-date-assist-btn"
                      type="button"
                      className="btn btn-soft btn-sm"
                      onClick={handleRunOcrAssist}
                      disabled={ocrLoading || !imageUrl}
                      title="OCR date-assist placeholder hook"
                    >
                      {ocrLoading ? (
                        <Loader2 size={13} className="spin" />
                      ) : (
                        <Sparkles size={13} />
                      )}
                      {ocrLoading ? 'Reading…' : 'Scan Date (Demo)'}
                    </button>
                    {imageUrl && (
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => {
                          setImageUrl(undefined);
                          setImageMeta(undefined);
                          setImageFilename(undefined);
                          setOcrNote('');
                        }}
                        aria-label="Remove photo"
                      >
                        <Trash2 size={13} />
                      </button>
                    )}
                  </div>

                  {imageMeta?.originalBytes && imageMeta?.compressedBytes && (
                    <span className="field-hint">
                      Compressed: {formatBytes(imageMeta.originalBytes)} →{' '}
                      <strong>{formatBytes(imageMeta.compressedBytes)}</strong>
                    </span>
                  )}

                  {ocrNote && <div className="ocr-note">{ocrNote}</div>}
                  {errors.image && <span className="field-error">{errors.image}</span>}
                </div>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
                  onChange={handleImageSelected}
                  className="sr-only"
                  aria-label="Upload product image"
                />
                <input
                  ref={cameraInputRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={handleImageSelected}
                  className="sr-only"
                  aria-label="Capture product photo with camera"
                />
              </div>
            </div>

            {/* Name */}
            <div className="field">
              <label htmlFor="prod-name" className="field-label">
                Product Name *
              </label>
              <input
                id="prod-name"
                type="text"
                className={`input ${errors.name ? 'has-error' : ''}`}
                placeholder="e.g., Organic Whole Milk, Paracetamol 500mg"
                value={name}
                onChange={(e) => setName(e.target.value)}
                autoFocus
              />
              {errors.name && <span className="field-error">{errors.name}</span>}
            </div>

            {/* Brand / Notes */}
            <div className="field">
              <label htmlFor="prod-notes" className="field-label">
                Brand / Notes
                <span className="field-hint">Optional</span>
              </label>
              <input
                id="prod-notes"
                type="text"
                className="input"
                placeholder="e.g., Valley Creamery · Keep refrigerated after opening"
                value={brandNotes}
                onChange={(e) => setBrandNotes(e.target.value)}
              />
              {errors.brandNotes && <span className="field-error">{errors.brandNotes}</span>}
            </div>

            {/* Category & Storage */}
            <div className="form-grid-2">
              <div className="field">
                <label htmlFor="prod-category" className="field-label">
                  Category
                </label>
                <select
                  id="prod-category"
                  className="select"
                  value={category}
                  onChange={(e) => setCategory(e.target.value as ProductCategory)}
                >
                  {PRODUCT_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div className="field">
                <label htmlFor="prod-storage" className="field-label">
                  Storage Location
                </label>
                <select
                  id="prod-storage"
                  className="select"
                  value={storageLocation}
                  onChange={(e) => setStorageLocation(e.target.value as StorageLocation)}
                >
                  {STORAGE_LOCATIONS.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Quantity & Unit */}
            <div className="form-grid-2">
              <div className="field">
                <label htmlFor="prod-qty" className="field-label">
                  Quantity
                </label>
                <input
                  id="prod-qty"
                  type="number"
                  min="0.1"
                  step="any"
                  className={`input tabular ${errors.quantity ? 'has-error' : ''}`}
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                />
                {errors.quantity && <span className="field-error">{errors.quantity}</span>}
              </div>

              <div className="field">
                <label htmlFor="prod-unit" className="field-label">
                  Unit
                </label>
                <select
                  id="prod-unit"
                  className="select"
                  value={unit}
                  onChange={(e) => setUnit(e.target.value)}
                >
                  {QUANTITY_UNITS.map((u) => (
                    <option key={u} value={u}>
                      {u}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Dates */}
            <div className="form-grid-2">
              <div className="field">
                <label htmlFor="prod-purchase-date" className="field-label">
                  Purchase Date
                  <span className="field-hint">Optional</span>
                </label>
                <input
                  id="prod-purchase-date"
                  type="date"
                  className={`input mono ${errors.purchaseDate ? 'has-error' : ''}`}
                  value={purchaseDate}
                  onChange={(e) => setPurchaseDate(e.target.value)}
                />
                {errors.purchaseDate && (
                  <span className="field-error">{errors.purchaseDate}</span>
                )}
              </div>

              <div className="field">
                <label htmlFor="prod-expiry-date" className="field-label">
                  Expiry Date *
                </label>
                <input
                  id="prod-expiry-date"
                  type="date"
                  className={`input mono ${errors.expiryDate ? 'has-error' : ''}`}
                  value={expiryDate}
                  onChange={(e) => setExpiryDate(e.target.value)}
                />
                {errors.expiryDate && <span className="field-error">{errors.expiryDate}</span>}
              </div>
            </div>

            {/* Quick expiry presets */}
            <div className="preset-row" aria-label="Quick expiry presets">
              <span className="field-hint">Quick set:</span>
              {[
                { label: 'Today', days: 0 },
                { label: '+1d', days: 1 },
                { label: '+3d', days: 3 },
                { label: '+7d', days: 7 },
                { label: '+30d', days: 30 },
              ].map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  className="chip-btn"
                  onClick={() => setExpiryDate(addDaysToDateKey(new Date(), preset.days))}
                >
                  {preset.label}
                </button>
              ))}
            </div>

            {/* Reminder Offsets */}
            <div className="field">
              <span className="field-label">
                Reminder Offsets
                <span className="field-hint">Days before expiry (0 = expiry day)</span>
              </span>
              <div className="preset-row">
                {allChipOffsets.map((day) => {
                  const active = reminderOffsets.includes(day);
                  return (
                    <button
                      key={day}
                      type="button"
                      className={`chip-btn mono ${active ? 'is-active' : ''}`}
                      onClick={() => toggleOffset(day)}
                      aria-pressed={active}
                    >
                      {day === 0 ? '0d (Expiry day)' : `${day}d before`}
                    </button>
                  );
                })}
              </div>

              <div className="custom-offset-row">
                <input
                  id="custom-offset-input"
                  type="number"
                  min="0"
                  max="365"
                  className="input mono"
                  placeholder="Custom days"
                  value={customOffsetInput}
                  onChange={(e) => setCustomOffsetInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addCustomOffset();
                    }
                  }}
                />
                <button type="button" className="btn btn-secondary btn-sm" onClick={addCustomOffset}>
                  <Plus size={13} />
                  Add Offset
                </button>
              </div>
              {errors.reminderOffsets && (
                <span className="field-error">{errors.reminderOffsets}</span>
              )}
            </div>

            {/* Optional Barcode / QR fallback */}
            <div className="field">
              <label htmlFor="prod-barcode" className="field-label">
                Barcode / QR Code
                <span className="field-hint">Manual fallback</span>
              </label>
              <div className="barcode-row">
                <input
                  id="prod-barcode"
                  type="text"
                  className="input mono"
                  placeholder="e.g., 8901234567890"
                  value={barcode}
                  onChange={(e) => setBarcode(e.target.value)}
                />
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={handleBarcodeLookup}
                >
                  <ScanBarcode size={14} />
                  Lookup
                </button>
              </div>
              {barcodeNote && <span className="field-hint">{barcodeNote}</span>}
            </div>
          </div>

          <div className="modal-footer">
            <button type="button" className="btn btn-secondary" onClick={onClose}>
              Cancel
            </button>
            <button
              id="save-product-submit-btn"
              type="submit"
              className="btn btn-primary"
              disabled={submitting || compressing}
            >
              {submitting ? 'Saving…' : editingProduct ? 'Save Changes' : 'Add Product'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
