import React, { useEffect, useMemo, useState } from 'react';
import {
  decodeVehicleVin,
  fetchVehicleMakes,
  fetchVehicleModels,
  fetchVehiclePhotos,
  fetchVehicleSpecs,
  fetchVehicleTrims,
  fetchVehicleYears,
  type VehicleMakeOption,
  type VehicleModelOption,
  type VehiclePhotoItem,
  type VehicleTrimOption,
} from '../api/client';
import { MaterialIcon, SafeImage } from '../components/MaterialIcon';
import { PageHeader } from '../components/PageHeader';
import { VehicleSpecsCard } from '../components/VehicleSpecsCard';
import { LUXURY_CAR_PRESETS } from '../constants/assets';
import { useApp } from '../context/AppContext';
import type { VehicleTechnicalSpecs } from '../types';
import { getCurrentPersianDate } from '../utils/persian';

export function AdminOrderNewScreen() {
  const {
    createOrder,
    updateOrderDetails,
    editingOrderId,
    orders,
    isMutating,
    goBack,
    showToast,
    t,
    formatNumber,
    localizeText,
  } = useApp();
  const [activeStep, setActiveStep] = useState<1 | 2 | 3>(1);

  const editingOrder = editingOrderId
    ? orders.find((o) => o.id === editingOrderId)
    : undefined;

  const generateNextOrderCode = () => `ORD-1403-${String(43 + orders.length).padStart(4, '0')}`;

  const [customerName, setCustomerName] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [vehicleModel, setVehicleModel] = useState('');
  const [vehicleColor, setVehicleColor] = useState('سفید صدفی');
  const [vin, setVin] = useState('');
  const [invoiceAmount, setInvoiceAmount] = useState(t.adminOrderNew.defaultInvoiceAmount);
  const [orderCode, setOrderCode] = useState(generateNextOrderCode);
  const [imageUrl, setImageUrl] = useState(LUXURY_CAR_PRESETS[0].url);
  const [formError, setFormError] = useState<string | null>(null);

  // Live online automotive catalog state
  const [years, setYears] = useState<string[]>([]);
  const [makes, setMakes] = useState<VehicleMakeOption[]>([]);
  const [models, setModels] = useState<VehicleModelOption[]>([]);
  const [trims, setTrims] = useState<VehicleTrimOption[]>([]);

  const [selectedYear, setSelectedYear] = useState<string>('2024');
  const [selectedMake, setSelectedMake] = useState<string>('');
  const [selectedModel, setSelectedModel] = useState<string>('');
  const [selectedTrimId, setSelectedTrimId] = useState<string>('');

  const [makeFilter, setMakeFilter] = useState('');
  const [modelFilter, setModelFilter] = useState('');
  const [showManualTitle, setShowManualTitle] = useState(false);

  const [loadingYears, setLoadingYears] = useState(false);
  const [loadingMakes, setLoadingMakes] = useState(false);
  const [loadingModels, setLoadingModels] = useState(false);
  const [loadingTrims, setLoadingTrims] = useState(false);
  const [loadingSpecs, setLoadingSpecs] = useState(false);
  const [decodingVin, setDecodingVin] = useState(false);
  const [catalogError, setCatalogError] = useState<string | null>(null);

  const [vehicleSpecs, setVehicleSpecs] = useState<VehicleTechnicalSpecs | undefined>(undefined);
  const [onlinePhotos, setOnlinePhotos] = useState<VehiclePhotoItem[]>([]);
  const [loadingPhotos, setLoadingPhotos] = useState(false);
  const [photoSearchQuery, setPhotoSearchQuery] = useState('');

  const carPresetLabels = [
    t.cars.landCruiser,
    t.cars.lexusLx600,
    t.cars.mercedesGle,
    t.cars.porscheCayenne,
    t.cars.rangeRover,
  ];

  // Auto-match showcase image preset when selecting major luxury brands/models
  const autoMatchPresetImage = (makeName: string, modelName: string) => {
    const combined = `${makeName} ${modelName}`.toLowerCase();
    if (combined.includes('lexus')) setImageUrl(LUXURY_CAR_PRESETS[1].url);
    else if (combined.includes('mercedes') || combined.includes('amg'))
      setImageUrl(LUXURY_CAR_PRESETS[2].url);
    else if (combined.includes('porsche') || combined.includes('cayenne'))
      setImageUrl(LUXURY_CAR_PRESETS[3].url);
    else if (combined.includes('range rover') || combined.includes('land rover'))
      setImageUrl(LUXURY_CAR_PRESETS[4].url);
    else if (combined.includes('land cruiser') || combined.includes('toyota'))
      setImageUrl(LUXURY_CAR_PRESETS[0].url);
  };

  // Initialize form from editingOrder or fresh defaults
  useEffect(() => {
    setFormError(null);
    setCatalogError(null);
    setActiveStep(1);
    if (editingOrder) {
      setCustomerName(localizeText(editingOrder.customerName));
      setCustomerEmail(editingOrder.customerEmail);
      const colorText = localizeText(editingOrder.vehicleColor);
      setVehicleColor(colorText);
      setVehicleModel(`${localizeText(editingOrder.vehicleModel)} — ${colorText}`);
      setVin(editingOrder.vin);
      setInvoiceAmount(localizeText(editingOrder.invoiceAmount));
      setOrderCode(editingOrder.id);
      setImageUrl(editingOrder.imageUrl || LUXURY_CAR_PRESETS[0].url);
      setVehicleSpecs(editingOrder.vehicleSpecs);
      if (editingOrder.vehicleSpecs) {
        if (editingOrder.vehicleSpecs.year) setSelectedYear(editingOrder.vehicleSpecs.year);
        setSelectedMake(editingOrder.vehicleSpecs.make);
        setSelectedModel(editingOrder.vehicleSpecs.model);
        setSelectedTrimId(editingOrder.vehicleSpecs.vehicleId || '');
        setPhotoSearchQuery(
          [editingOrder.vehicleSpecs.year, editingOrder.vehicleSpecs.make, editingOrder.vehicleSpecs.model]
            .filter(Boolean)
            .join(' ')
        );
      } else {
        setPhotoSearchQuery(editingOrder.vehicleModel);
      }
    } else {
      setCustomerName('');
      setCustomerEmail('');
      setVehicleColor('سفید صدفی');
      setVehicleModel('');
      setVin('');
      setInvoiceAmount(t.adminOrderNew.defaultInvoiceAmount);
      setOrderCode(`ORD-1403-${String(43 + orders.length).padStart(4, '0')}`);
      setImageUrl(LUXURY_CAR_PRESETS[0].url);
      setVehicleSpecs(undefined);
      setOnlinePhotos([]);
      setPhotoSearchQuery('');
      setSelectedYear('2024');
      setSelectedMake('');
      setSelectedModel('');
      setSelectedTrimId('');
    }
  }, [editingOrder?.id, orders.length, t.adminOrderNew.defaultInvoiceAmount]);

  const loadVehiclePhotos = async (
    params: { make?: string; model?: string; year?: string; q?: string },
    autoApplyFirst = false
  ) => {
    if (!params.q && !params.make) return;
    setLoadingPhotos(true);
    try {
      const res = await fetchVehiclePhotos(params);
      setOnlinePhotos(res.photos);
      if (autoApplyFirst && res.photos.length > 0) {
        setImageUrl(res.photos[0].url);
      }
    } catch {
      setOnlinePhotos([]);
    } finally {
      setLoadingPhotos(false);
    }
  };

  // Auto-load photos when opening edit order
  useEffect(() => {
    if (!editingOrder) return;
    if (editingOrder.vehicleSpecs?.make) {
      void loadVehiclePhotos(
        {
          make: editingOrder.vehicleSpecs.make,
          model: editingOrder.vehicleSpecs.model,
          year: editingOrder.vehicleSpecs.year,
        },
        false
      );
    } else if (editingOrder.vehicleModel) {
      void loadVehiclePhotos({ q: editingOrder.vehicleModel }, false);
    }
  }, [editingOrder?.id]);

  // Load model years once
  useEffect(() => {
    let active = true;
    setLoadingYears(true);
    fetchVehicleYears()
      .then((res) => {
        if (!active) return;
        setYears(res.years);
        if (!editingOrder && res.years.length > 0 && !res.years.includes(selectedYear)) {
          setSelectedYear(res.years[0]);
        }
      })
      .catch(() => {
        if (active) setCatalogError(t.adminOrderNew.catalogFallbackNote);
      })
      .finally(() => {
        if (active) setLoadingYears(false);
      });
    return () => {
      active = false;
    };
  }, []);

  // Load makes whenever selectedYear changes
  useEffect(() => {
    if (!selectedYear) return;
    let active = true;
    setLoadingMakes(true);
    setCatalogError(null);
    fetchVehicleMakes(selectedYear)
      .then((res) => {
        if (!active) return;
        setMakes(res.makes);
      })
      .catch(() => {
        if (active) {
          setMakes([]);
          setCatalogError(t.adminOrderNew.catalogFallbackNote);
        }
      })
      .finally(() => {
        if (active) setLoadingMakes(false);
      });
    return () => {
      active = false;
    };
  }, [selectedYear, t.adminOrderNew.catalogFallbackNote]);

  // Load models whenever selectedYear or selectedMake changes
  useEffect(() => {
    if (!selectedYear || !selectedMake) {
      setModels([]);
      return;
    }
    let active = true;
    setLoadingModels(true);
    fetchVehicleModels(selectedYear, selectedMake)
      .then((res) => {
        if (!active) return;
        setModels(res.models);
      })
      .catch(() => {
        if (active) setModels([]);
      })
      .finally(() => {
        if (active) setLoadingModels(false);
      });
    return () => {
      active = false;
    };
  }, [selectedYear, selectedMake]);

  // Load trims whenever selectedYear + selectedMake + selectedModel are set
  useEffect(() => {
    if (!selectedYear || !selectedMake || !selectedModel) {
      setTrims([]);
      return;
    }
    let active = true;
    setLoadingTrims(true);
    fetchVehicleTrims(selectedYear, selectedMake, selectedModel)
      .then((res) => {
        if (!active) return;
        setTrims(res.trims);
        // Automatically fetch detailed specs of the primary variant when no trim chosen yet
        if (res.trims.length > 0 && !selectedTrimId && !editingOrder?.vehicleSpecs) {
          const firstId = res.trims[0].id;
          setSelectedTrimId(firstId);
          setLoadingSpecs(true);
          fetchVehicleSpecs(firstId)
            .then((specRes) => {
              if (!active) return;
              setVehicleSpecs(specRes.specs);
            })
            .catch(() => {
              // Keep base model specs on transient failure
            })
            .finally(() => {
              if (active) setLoadingSpecs(false);
            });
        }
      })
      .catch(() => {
        if (active) setTrims([]);
      })
      .finally(() => {
        if (active) setLoadingTrims(false);
      });
    return () => {
      active = false;
    };
  }, [selectedYear, selectedMake, selectedModel]);

  const filteredMakes = useMemo(() => {
    const q = makeFilter.trim().toLowerCase();
    if (!q) return makes;
    return makes.filter((m) => m.name.toLowerCase().includes(q));
  }, [makes, makeFilter]);

  const filteredModels = useMemo(() => {
    const q = modelFilter.trim().toLowerCase();
    if (!q) return models;
    return models.filter((m) => m.name.toLowerCase().includes(q));
  }, [models, modelFilter]);

  const syncTitleFromCatalog = (yearVal: string, makeVal: string, modelVal: string, colorVal: string) => {
    if (!makeVal || !modelVal) return;
    const baseName = `${makeVal} ${modelVal} ${yearVal}`.trim();
    const cleanColor = colorVal.trim();
    setVehicleModel(cleanColor ? `${baseName} — ${cleanColor}` : baseName);
  };

  const handleSelectYear = (yearVal: string) => {
    setSelectedYear(yearVal);
    setSelectedMake('');
    setSelectedModel('');
    setSelectedTrimId('');
    setVehicleSpecs(undefined);
  };

  const handleSelectMake = (makeVal: string) => {
    setSelectedMake(makeVal);
    setSelectedModel('');
    setSelectedTrimId('');
    setModelFilter('');
    setVehicleSpecs(undefined);
    autoMatchPresetImage(makeVal, '');
  };

  const handleSelectModel = (modelVal: string) => {
    setSelectedModel(modelVal);
    setSelectedTrimId('');
    if (!modelVal) {
      setVehicleSpecs(undefined);
      return;
    }
    syncTitleFromCatalog(selectedYear, selectedMake, modelVal, vehicleColor);
    autoMatchPresetImage(selectedMake, modelVal);
    setVehicleSpecs({
      source: 'fueleconomy',
      make: selectedMake,
      model: modelVal,
      year: selectedYear,
    });
    const nextQ = [selectedYear, selectedMake, modelVal].filter(Boolean).join(' ');
    setPhotoSearchQuery(nextQ);
    void loadVehiclePhotos(
      { make: selectedMake, model: modelVal, year: selectedYear },
      true
    );
  };

  const handleSelectTrim = async (trimId: string) => {
    setSelectedTrimId(trimId);
    if (!trimId) return;
    setLoadingSpecs(true);
    try {
      const res = await fetchVehicleSpecs(trimId);
      setVehicleSpecs(res.specs);
      syncTitleFromCatalog(
        res.specs.year || selectedYear,
        res.specs.make || selectedMake,
        res.specs.model || selectedModel,
        vehicleColor
      );
    } catch {
      // Retain existing baseline specs
    } finally {
      setLoadingSpecs(false);
    }
  };

  const handleColorChange = (nextColor: string) => {
    setVehicleColor(nextColor);
    if (selectedMake && selectedModel) {
      syncTitleFromCatalog(selectedYear, selectedMake, selectedModel, nextColor);
    } else if (vehicleModel.includes('—')) {
      const [basePart] = vehicleModel.split('—').map((s) => s.trim());
      setVehicleModel(nextColor.trim() ? `${basePart} — ${nextColor.trim()}` : basePart);
    }
  };

  const handleDecodeVin = async () => {
    const cleanVin = vin.trim().toUpperCase().replace(/[\s-]+/g, '');
    if (cleanVin.length < 11) {
      setFormError(t.adminOrderNew.errVin);
      return;
    }
    setFormError(null);
    setDecodingVin(true);
    try {
      const res = await decodeVehicleVin(cleanVin);
      const decoded = res.specs;
      setVin(cleanVin);
      setVehicleSpecs(decoded);
      if (decoded.year) setSelectedYear(decoded.year);
      if (decoded.make) setSelectedMake(decoded.make);
      if (decoded.model) setSelectedModel(decoded.model);
      if (decoded.vehicleId) setSelectedTrimId(decoded.vehicleId);
      syncTitleFromCatalog(
        decoded.year || selectedYear,
        decoded.make,
        decoded.model,
        vehicleColor
      );
      autoMatchPresetImage(decoded.make, decoded.model);
      const nextQ = [decoded.year || selectedYear, decoded.make, decoded.model]
        .filter(Boolean)
        .join(' ');
      setPhotoSearchQuery(nextQ);
      void loadVehiclePhotos(
        { make: decoded.make, model: decoded.model, year: decoded.year || selectedYear },
        true
      );
      showToast(t.adminOrderNew.vinDecodedSuccess);
    } catch (err) {
      const msg = err instanceof Error ? err.message : t.adminOrderNew.catalogFallbackNote;
      showToast(msg, 'warning');
    } finally {
      setDecodingVin(false);
    }
  };

  const handleCustomPhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!/^image\/(jpeg|jpg|png|webp)$/.test(file.type)) {
      showToast(t.adminOrderNew.photoTypeError, 'warning');
      e.target.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!dataUrl) return;
      const img = new Image();
      img.onload = () => {
        const maxWidth = 960;
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const targetW = Math.max(1, Math.round(img.width * scale));
        const targetH = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, targetW, targetH);
        const compressed = canvas.toDataURL('image/jpeg', 0.84);
        setImageUrl(compressed);
        showToast(t.adminOrderNew.photoUploadedToast);
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const validateStep = (step: 1 | 2 | 3): string | null => {
    if (step === 1) {
      if (!customerName.trim()) return t.adminOrderNew.errCustomerName;
      if (!customerEmail.trim() || !customerEmail.includes('@'))
        return t.adminOrderNew.errCustomerEmail;
    }
    if (step === 2) {
      if (!vehicleModel.trim()) return t.adminOrderNew.errVehicleModel;
      if (!vin.trim()) return t.adminOrderNew.errVin;
    }
    if (step === 3) {
      if (!invoiceAmount.trim()) return t.adminOrderNew.errInvoice;
    }
    return null;
  };

  const handleNextStep = () => {
    const err = validateStep(activeStep);
    if (err) {
      setFormError(err);
      return;
    }
    setFormError(null);
    if (activeStep === 1) setActiveStep(2);
    else if (activeStep === 2) setActiveStep(3);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    for (const st of [1, 2, 3] as const) {
      const err = validateStep(st);
      if (err) {
        setActiveStep(st);
        setFormError(err);
        return;
      }
    }
    setFormError(null);

    const payloadSpecs =
      vehicleSpecs ??
      (selectedMake && selectedModel
        ? {
            source: 'manual' as const,
            make: selectedMake,
            model: selectedModel,
            year: selectedYear,
          }
        : undefined);

    if (editingOrder) {
      updateOrderDetails(editingOrder.id, {
        customerName: customerName.trim(),
        customerEmail: customerEmail.trim(),
        vehicleModel: vehicleModel.trim(),
        vin: vin.trim().toUpperCase(),
        invoiceAmount: invoiceAmount.trim(),
        imageUrl,
        vehicleSpecs: payloadSpecs,
      });
    } else {
      createOrder({
        customerName: customerName.trim(),
        customerEmail: customerEmail.trim(),
        vehicleModel: vehicleModel.trim(),
        vin: vin.trim().toUpperCase(),
        invoiceAmount: invoiceAmount.trim(),
        orderCode: orderCode.trim() || generateNextOrderCode(),
        imageUrl,
        vehicleSpecs: payloadSpecs,
      });
    }
  };

  return (
    <div className="min-h-screen w-full bg-canvas flex flex-col justify-between pb-24 lg:pb-10">
      <PageHeader
        title={
          editingOrder
            ? t.adminOrderNew.editTitle(editingOrder.id)
            : t.adminOrderNew.createTitle
        }
        kicker={t.adminOrderNew.kicker}
        onBack={goBack}
      />

      <main className="px-page-margin lg:px-0 grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg flex-1 items-start">
        <div className="lg:col-span-8 flex flex-col gap-gutter-lg">
          {/* Interactive 3-Step Form Wizard Indicator */}
          <div className="grid grid-cols-3 gap-gutter-sm">
            {[
              { step: 1 as const, label: t.adminOrderNew.step1Tab },
              { step: 2 as const, label: t.adminOrderNew.step2Tab },
              { step: 3 as const, label: t.adminOrderNew.step3Tab },
            ].map((item) => (
              <button
                key={item.step}
                type="button"
                onClick={() => {
                  setFormError(null);
                  setActiveStep(item.step);
                }}
                className={`rounded-full py-gutter-xs px-gutter-sm text-center font-label text-label-sm transition-colors whitespace-nowrap ${
                  activeStep === item.step
                    ? 'bg-cta text-on-cta'
                    : 'bg-surface-card border border-line text-ink-muted hover:border-accent'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <form
            onSubmit={handleSubmit}
            noValidate
            className="rounded-lg bg-surface-card border border-line card-elevated p-gutter-lg lg:p-gutter-xl flex flex-col gap-gutter-md"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-title text-title-md text-ink">
                {activeStep === 1
                  ? t.adminOrderNew.step1Title
                  : activeStep === 2
                    ? t.adminOrderNew.step2Title
                    : t.adminOrderNew.step3Title}
              </h2>
              <span className="font-label text-label-sm text-brand tabular-nums">
                {t.adminOrderNew.stepCounter(formatNumber(activeStep))}
              </span>
            </div>

            {formError && (
              <div
                role="alert"
                className="rounded-md bg-danger/12 border border-danger/40 px-gutter-md py-gutter-xs font-label text-label-sm text-danger flex items-center gap-gutter-xs"
              >
                <MaterialIcon name="error_outline" className="text-title-md shrink-0" />
                <span>{formError}</span>
              </div>
            )}

            {activeStep === 1 && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-sm text-ink-muted">
                    {t.adminOrderNew.customerNameLabel}
                  </span>
                  <input
                    type="text"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder={t.adminOrderNew.customerNamePlaceholder}
                    required
                    className="w-full rounded-md bg-surface-subtle border border-line px-gutter-lg py-gutter-sm font-body text-body-md text-ink placeholder:text-ink-muted/70 focus:border-accent focus:outline-none"
                  />
                </label>

                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-sm text-ink-muted">
                    {t.adminOrderNew.customerEmailLabel}
                  </span>
                  <input
                    type="email"
                    dir="ltr"
                    value={customerEmail}
                    onChange={(e) => setCustomerEmail(e.target.value)}
                    placeholder="customer@example.com"
                    required
                    className="w-full rounded-md bg-surface-subtle border border-line px-gutter-lg py-gutter-sm font-body text-body-md text-ink text-left placeholder:text-ink-muted/70 focus:border-accent focus:outline-none"
                  />
                </label>
              </div>
            )}

            {activeStep === 2 && (
              <div className="flex flex-col gap-gutter-md">
                {/* Online VIN Lookup Strip */}
                <div className="rounded-md bg-surface-subtle border border-line p-gutter-md flex flex-col gap-gutter-xs">
                  <div className="flex items-center justify-between gap-gutter-xs">
                    <span className="font-label text-label-sm text-ink">
                      {t.adminOrderNew.vinLabel}
                    </span>
                    <span className="font-label text-label-sm text-brand">
                      {t.adminOrderNew.specsBadgeVin}
                    </span>
                  </div>
                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-gutter-xs">
                    <input
                      type="text"
                      dir="ltr"
                      value={vin}
                      onChange={(e) => setVin(e.target.value.toUpperCase())}
                      placeholder="JTMHV05J123456789"
                      required
                      className="flex-1 rounded-md bg-surface-card border border-line px-gutter-md py-gutter-sm font-body text-body-md text-ink text-left tabular-nums placeholder:text-ink-muted/70 focus:border-accent focus:outline-none"
                    />
                    <button
                      type="button"
                      disabled={decodingVin || vin.trim().length < 11}
                      onClick={() => void handleDecodeVin()}
                      className="inline-flex items-center justify-center gap-gutter-xs rounded-full bg-cta text-on-cta px-gutter-lg py-gutter-sm font-label text-label-sm hover:opacity-90 transition-opacity disabled:opacity-50 whitespace-nowrap cursor-pointer"
                    >
                      <MaterialIcon
                        name={decodingVin ? 'sync' : 'qr_code_scanner'}
                        className={`text-body-md ${decodingVin ? 'animate-spin' : ''}`}
                      />
                      <span>
                        {decodingVin ? t.adminOrderNew.decodingVin : t.adminOrderNew.decodeVinBtn}
                      </span>
                    </button>
                  </div>
                  <span className="font-label text-label-sm text-ink-muted">
                    {t.adminOrderNew.vinHint}
                  </span>
                </div>

                {/* Live Online Automotive Registry Cascading Selector */}
                <div className="rounded-md bg-surface-subtle border border-line p-gutter-md flex flex-col gap-gutter-md">
                  <div className="flex items-start justify-between gap-gutter-sm border-b border-line pb-gutter-xs">
                    <div className="flex flex-col">
                      <span className="font-title text-label-lg text-ink">
                        {t.adminOrderNew.catalogTitle}
                      </span>
                      <span className="font-label text-label-sm text-ink-muted">
                        {t.adminOrderNew.catalogSubtitle}
                      </span>
                    </div>
                    <span className="font-label text-label-sm text-brand shrink-0">
                      {t.adminOrderNew.specsBadgeOnline}
                    </span>
                  </div>

                  {catalogError && (
                    <span className="font-label text-label-sm text-warning">{catalogError}</span>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-sm">
                    {/* Year */}
                    <label className="flex flex-col gap-1">
                      <span className="font-label text-label-sm text-ink-muted">
                        {t.adminOrderNew.yearLabel}
                      </span>
                      <select
                        dir="ltr"
                        value={selectedYear}
                        onChange={(e) => handleSelectYear(e.target.value)}
                        disabled={loadingYears}
                        className="w-full rounded-md bg-surface-card border border-line px-gutter-sm py-gutter-sm font-body text-body-md text-ink tabular-nums focus:border-accent focus:outline-none"
                      >
                        <option value="">
                          {loadingYears
                            ? t.adminOrderNew.loadingYears
                            : t.adminOrderNew.selectYearPrompt}
                        </option>
                        {years.map((yr) => (
                          <option key={yr} value={yr}>
                            {yr}
                          </option>
                        ))}
                      </select>
                    </label>

                    {/* Make / Brand */}
                    <div className="flex flex-col gap-1">
                      <span className="font-label text-label-sm text-ink-muted">
                        {t.adminOrderNew.makeLabel}
                      </span>
                      <input
                        type="text"
                        dir="ltr"
                        value={makeFilter}
                        onChange={(e) => setMakeFilter(e.target.value)}
                        placeholder={t.adminOrderNew.makeSearchPlaceholder}
                        className="w-full rounded-md bg-surface-card border border-line px-gutter-sm py-1.5 font-label text-label-sm text-ink placeholder:text-ink-muted/60 focus:border-accent focus:outline-none"
                      />
                      <select
                        dir="ltr"
                        value={selectedMake}
                        onChange={(e) => handleSelectMake(e.target.value)}
                        disabled={!selectedYear || loadingMakes}
                        className="w-full rounded-md bg-surface-card border border-line px-gutter-sm py-gutter-sm font-body text-body-md text-ink focus:border-accent focus:outline-none disabled:opacity-60"
                      >
                        <option value="">
                          {loadingMakes
                            ? t.adminOrderNew.loadingMakes
                            : t.adminOrderNew.selectMakePrompt}
                        </option>
                        {selectedMake &&
                          !filteredMakes.some(
                            (m) => m.name.toLowerCase() === selectedMake.toLowerCase()
                          ) && <option value={selectedMake}>{selectedMake}</option>}
                        {filteredMakes.map((m) => (
                          <option key={m.name} value={m.name}>
                            {m.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    {/* Model */}
                    <div className="flex flex-col gap-1">
                      <span className="font-label text-label-sm text-ink-muted">
                        {t.adminOrderNew.modelLabel}
                      </span>
                      <input
                        type="text"
                        dir="ltr"
                        value={modelFilter}
                        onChange={(e) => setModelFilter(e.target.value)}
                        placeholder={t.adminOrderNew.modelSearchPlaceholder}
                        disabled={!selectedMake}
                        className="w-full rounded-md bg-surface-card border border-line px-gutter-sm py-1.5 font-label text-label-sm text-ink placeholder:text-ink-muted/60 focus:border-accent focus:outline-none disabled:opacity-60"
                      />
                      <select
                        dir="ltr"
                        value={selectedModel}
                        onChange={(e) => handleSelectModel(e.target.value)}
                        disabled={!selectedMake || loadingModels}
                        className="w-full rounded-md bg-surface-card border border-line px-gutter-sm py-gutter-sm font-body text-body-md text-ink focus:border-accent focus:outline-none disabled:opacity-60"
                      >
                        <option value="">
                          {loadingModels
                            ? t.adminOrderNew.loadingModels
                            : t.adminOrderNew.selectModelPrompt}
                        </option>
                        {selectedModel &&
                          !filteredModels.some(
                            (m) => m.name.toLowerCase() === selectedModel.toLowerCase()
                          ) && <option value={selectedModel}>{selectedModel}</option>}
                        {filteredModels.map((m) => (
                          <option key={m.name} value={m.name}>
                            {m.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    {/* Color */}
                    <label className="flex flex-col gap-1">
                      <span className="font-label text-label-sm text-ink-muted">
                        {t.adminOrderNew.colorLabel}
                      </span>
                      <input
                        type="text"
                        value={vehicleColor}
                        onChange={(e) => handleColorChange(e.target.value)}
                        placeholder={t.adminOrderNew.colorPlaceholder}
                        className="w-full rounded-md bg-surface-card border border-line px-gutter-sm py-gutter-sm font-body text-body-md text-ink placeholder:text-ink-muted/60 focus:border-accent focus:outline-none mt-auto"
                      />
                    </label>
                  </div>

                  {/* Trim / Powertrain Variant Selector */}
                  <div className="flex flex-col gap-1">
                    <div className="flex items-center justify-between">
                      <span className="font-label text-label-sm text-ink-muted">
                        {t.adminOrderNew.trimLabel}
                      </span>
                      {loadingSpecs && (
                        <span className="font-label text-label-sm text-brand">
                          {t.adminOrderNew.loadingSpecs}
                        </span>
                      )}
                    </div>
                    <select
                      dir="ltr"
                      value={selectedTrimId}
                      onChange={(e) => void handleSelectTrim(e.target.value)}
                      disabled={!selectedModel || loadingTrims || trims.length === 0}
                      className="w-full rounded-md bg-surface-card border border-line px-gutter-md py-gutter-sm font-body text-body-md text-ink focus:border-accent focus:outline-none disabled:opacity-60"
                    >
                      <option value="">
                        {loadingTrims
                          ? t.adminOrderNew.loadingTrims
                          : trims.length === 0 && selectedModel
                            ? t.adminOrderNew.noTrimsNote
                            : t.adminOrderNew.selectTrimPrompt}
                      </option>
                      {trims.map((tr) => (
                        <option key={tr.id} value={tr.id}>
                          {tr.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Manual Title Refine / Fallback Toggle */}
                  <div className="flex flex-col gap-gutter-xs pt-gutter-xs border-t border-line/70">
                    <div className="flex items-center justify-between gap-gutter-sm">
                      <span className="font-label text-label-sm text-ink-muted truncate">
                        {t.adminOrderNew.previewVehicle}{' '}
                        <strong className="text-ink font-title">
                          {vehicleModel || t.common.notEntered}
                        </strong>
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowManualTitle((v) => !v)}
                        className="font-label text-label-sm text-brand hover:underline shrink-0 cursor-pointer"
                      >
                        {showManualTitle
                          ? t.adminOrderNew.manualToggleHide
                          : t.adminOrderNew.manualToggleShow}
                      </button>
                    </div>
                    {(showManualTitle || (!selectedMake && !vehicleSpecs)) && (
                      <label className="flex flex-col gap-1">
                        <span className="font-label text-label-sm text-ink-muted">
                          {t.adminOrderNew.vehicleModelLabel}
                        </span>
                        <input
                          type="text"
                          value={vehicleModel}
                          onChange={(e) => setVehicleModel(e.target.value)}
                          placeholder={t.adminOrderNew.vehicleModelPlaceholder}
                          required
                          className="w-full rounded-md bg-surface-card border border-line px-gutter-md py-gutter-sm font-body text-body-md text-ink placeholder:text-ink-muted/70 focus:border-accent focus:outline-none"
                        />
                      </label>
                    )}
                  </div>
                </div>

                {/* Live Engineering Technical Specification Sheet */}
                {vehicleSpecs && <VehicleSpecsCard specs={vehicleSpecs} compact />}

                {/* Live Online Vehicle Photo Gallery + Custom Upload + Studio Presets */}
                <div className="rounded-md bg-surface-subtle border border-line p-gutter-md flex flex-col gap-gutter-md">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-sm border-b border-line pb-gutter-xs">
                    <div className="flex flex-col min-w-0">
                      <span className="font-title text-label-lg text-ink">
                        {t.adminOrderNew.photosTitle}
                      </span>
                      <span className="font-label text-label-sm text-ink-muted">
                        {t.adminOrderNew.photosSubtitle}
                      </span>
                    </div>
                    <label className="inline-flex items-center justify-center gap-gutter-xs rounded-full bg-surface-card border border-line hover:border-accent px-gutter-md py-1.5 font-label text-label-sm text-ink cursor-pointer shrink-0 whitespace-nowrap transition-colors">
                      <MaterialIcon name="add_a_photo" className="text-body-md text-brand" />
                      <span>{t.adminOrderNew.uploadPhotoBtn}</span>
                      <input
                        type="file"
                        accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                        onChange={handleCustomPhotoUpload}
                        className="hidden"
                      />
                    </label>
                  </div>

                  {/* Manual Online Photo Search Bar */}
                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-gutter-xs">
                    <input
                      type="text"
                      dir="ltr"
                      value={photoSearchQuery}
                      onChange={(e) => setPhotoSearchQuery(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          if (photoSearchQuery.trim()) {
                            void loadVehiclePhotos({ q: photoSearchQuery.trim() }, false);
                          }
                        }
                      }}
                      placeholder={t.adminOrderNew.photosSearchPlaceholder}
                      className="flex-1 rounded-md bg-surface-card border border-line px-gutter-md py-gutter-xs font-body text-body-md text-ink text-left placeholder:text-ink-muted/60 focus:border-accent focus:outline-none"
                    />
                    <button
                      type="button"
                      disabled={loadingPhotos || !photoSearchQuery.trim()}
                      onClick={() => void loadVehiclePhotos({ q: photoSearchQuery.trim() }, false)}
                      className="inline-flex items-center justify-center gap-gutter-xs rounded-full bg-surface-card border border-line hover:border-accent px-gutter-md py-gutter-xs font-label text-label-sm text-ink disabled:opacity-50 shrink-0 whitespace-nowrap cursor-pointer transition-colors"
                    >
                      <MaterialIcon
                        name={loadingPhotos ? 'sync' : 'image_search'}
                        className={`text-body-md text-brand ${loadingPhotos ? 'animate-spin' : ''}`}
                      />
                      <span>
                        {loadingPhotos
                          ? t.adminOrderNew.loadingPhotos
                          : t.adminOrderNew.photosSearchBtn}
                      </span>
                    </button>
                  </div>

                  {/* Online Matched Real Car Photos Grid */}
                  {loadingPhotos ? (
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-gutter-xs">
                      {[1, 2, 3, 4].map((idx) => (
                        <div
                          key={idx}
                          className="h-24 rounded-md bg-surface-card border border-line animate-pulse"
                        />
                      ))}
                    </div>
                  ) : onlinePhotos.length > 0 ? (
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-gutter-xs">
                      {onlinePhotos.map((photo) => {
                        const active = imageUrl === photo.url;
                        return (
                          <button
                            key={photo.url}
                            type="button"
                            onClick={() => setImageUrl(photo.url)}
                            aria-pressed={active}
                            title={photo.title}
                            className={`rounded-md border p-1 flex flex-col gap-1 text-start transition-all cursor-pointer ${
                              active
                                ? 'border-accent bg-surface-elevated ring-1 ring-accent'
                                : 'border-line bg-surface-card hover:border-accent/60'
                            }`}
                          >
                            <SafeImage
                              src={photo.url}
                              alt={photo.title}
                              className="w-full h-24 object-cover rounded-sm"
                            />
                            <span className="bidi-ltr font-label text-[11px] text-ink truncate w-full text-start">
                              {photo.title}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    (selectedMake || photoSearchQuery) && (
                      <p className="font-label text-label-sm text-ink-muted">
                        {t.adminOrderNew.photosEmpty}
                      </p>
                    )
                  )}

                  {/* Built-in Studio Showcase Presets */}
                  <div className="flex flex-col gap-gutter-xs pt-gutter-xs border-t border-line/70">
                    <span className="font-label text-label-sm text-ink-muted">
                      {t.adminOrderNew.studioPresetsLabel}
                    </span>
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-gutter-xs">
                      {LUXURY_CAR_PRESETS.map((preset, idx) => {
                        const active = imageUrl === preset.url;
                        const label = carPresetLabels[idx] ?? preset.label;
                        return (
                          <button
                            key={preset.url}
                            type="button"
                            onClick={() => setImageUrl(preset.url)}
                            aria-pressed={active}
                            className={`rounded-md border p-1.5 flex flex-col gap-1 text-start transition-colors cursor-pointer ${
                              active
                                ? 'border-accent bg-surface-elevated'
                                : 'border-line bg-surface-card hover:border-accent/60'
                            }`}
                          >
                            <SafeImage
                              src={preset.url}
                              alt={label}
                              className="w-full h-16 object-cover rounded-sm"
                            />
                            <span className="font-label text-[11px] text-ink truncate w-full">
                              {label}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {activeStep === 3 && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-sm text-ink-muted">
                    {t.adminOrderNew.invoiceAmountLabel}
                  </span>
                  <input
                    type="text"
                    value={invoiceAmount}
                    onChange={(e) => setInvoiceAmount(e.target.value)}
                    placeholder={t.adminOrderNew.invoiceAmountPlaceholder}
                    required
                    className="w-full rounded-md bg-surface-subtle border border-line px-gutter-md py-gutter-sm font-body text-body-md text-ink tabular-nums placeholder:text-ink-muted/70 focus:border-accent focus:outline-none"
                  />
                </label>

                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-sm text-ink-muted">
                    {t.adminOrderNew.orderCodeLabel}{' '}
                    {editingOrder ? t.adminOrderNew.orderCodeFixedNote : ''}
                  </span>
                  <input
                    type="text"
                    dir="ltr"
                    value={orderCode}
                    readOnly={Boolean(editingOrder)}
                    onChange={(e) => setOrderCode(e.target.value.toUpperCase())}
                    className="w-full rounded-md bg-surface-subtle border border-line px-gutter-md py-gutter-sm font-body text-body-md text-ink text-left tabular-nums focus:border-accent focus:outline-none read-only:opacity-65 read-only:cursor-not-allowed"
                  />
                </label>
              </div>
            )}

            <div className="flex items-center gap-gutter-sm pt-gutter-sm">
              {activeStep > 1 && (
                <button
                  type="button"
                  onClick={() => {
                    setFormError(null);
                    setActiveStep((s) => (s === 3 ? 2 : 1));
                  }}
                  className="rounded-full bg-surface-subtle border border-line text-ink py-gutter-md px-gutter-xl font-label text-label-sm hover:border-accent transition-colors whitespace-nowrap"
                >
                  {t.adminOrderNew.prevStep}
                </button>
              )}

              {activeStep < 3 ? (
                <button
                  type="button"
                  onClick={handleNextStep}
                  className="flex-1 rounded-full bg-cta text-on-cta py-gutter-md px-gutter-xl font-label text-label-lg hover:opacity-90 transition-opacity whitespace-nowrap"
                >
                  {t.adminOrderNew.nextStep}
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={isMutating}
                  className="flex-1 rounded-full bg-cta text-on-cta py-gutter-md px-gutter-xl font-label text-label-lg hover:opacity-90 transition-opacity disabled:opacity-60 whitespace-nowrap"
                >
                  <span>
                    {isMutating
                      ? t.common.saving
                      : editingOrder
                        ? t.adminOrderNew.saveChanges
                        : t.adminOrderNew.saveAndInvite}
                  </span>
                </button>
              )}
            </div>
          </form>
        </div>

        {/* Live Draft Preview Card */}
        <section className="lg:col-span-4 rounded-lg bg-surface-card border border-line card-elevated p-gutter-lg flex flex-col gap-gutter-md">
          <SafeImage
            src={imageUrl}
            alt={vehicleModel || t.adminOrderNew.previewAlt}
            className="w-full h-36 object-cover rounded-md border border-line"
          />

          <div className="flex items-center justify-between">
            <div className="flex flex-col">
              <span className="font-label text-label-sm text-ink-muted">
                {t.adminOrderNew.previewTitle}
              </span>
              <span className="bidi-ltr font-title text-title-md text-ink tabular-nums text-start">
                {orderCode || '—'}
              </span>
            </div>
            <span className="font-label text-label-sm text-brand tabular-nums">
              {formatNumber(getCurrentPersianDate())}
            </span>
          </div>

          <div className="flex flex-col gap-gutter-xs pt-gutter-sm border-t border-line font-label text-label-sm">
            <div className="flex items-center justify-between gap-gutter-xs">
              <span className="text-ink-muted">{t.adminOrderNew.previewCustomer}</span>
              <span className="text-ink truncate">{customerName || t.common.notEntered}</span>
            </div>
            <div className="flex items-center justify-between gap-gutter-xs">
              <span className="text-ink-muted">{t.adminOrderNew.previewVehicle}</span>
              <span className="text-ink truncate">{vehicleModel || t.common.notEntered}</span>
            </div>
            <div className="flex items-center justify-between gap-gutter-xs">
              <span className="text-ink-muted">{t.adminOrderNew.previewVin}</span>
              <span className="bidi-ltr text-ink tabular-nums truncate">{vin || '—'}</span>
            </div>
            <div className="flex items-center justify-between gap-gutter-xs">
              <span className="text-ink-muted">{t.adminOrderNew.previewInvoice}</span>
              <span className="text-brand tabular-nums">{invoiceAmount || '—'}</span>
            </div>

            {vehicleSpecs && (
              <>
                {vehicleSpecs.engine && (
                  <div className="flex items-center justify-between gap-gutter-xs pt-1 border-t border-line/60">
                    <span className="text-ink-muted">{t.vehicleSpecs.engine}</span>
                    <span className="bidi-ltr text-ink truncate">{vehicleSpecs.engine}</span>
                  </div>
                )}
                {vehicleSpecs.transmission && (
                  <div className="flex items-center justify-between gap-gutter-xs">
                    <span className="text-ink-muted">{t.vehicleSpecs.transmission}</span>
                    <span className="bidi-ltr text-ink truncate">{vehicleSpecs.transmission}</span>
                  </div>
                )}
                {vehicleSpecs.driveType && (
                  <div className="flex items-center justify-between gap-gutter-xs">
                    <span className="text-ink-muted">{t.vehicleSpecs.driveType}</span>
                    <span className="bidi-ltr text-ink truncate">{vehicleSpecs.driveType}</span>
                  </div>
                )}
                {vehicleSpecs.combinedMpg && (
                  <div className="flex items-center justify-between gap-gutter-xs">
                    <span className="text-ink-muted">{t.vehicleSpecs.fuelEconomy}</span>
                    <span className="bidi-ltr text-brand tabular-nums">
                      {vehicleSpecs.combinedMpg} {t.vehicleSpecs.mpgUnit}
                    </span>
                  </div>
                )}
              </>
            )}
          </div>

          <p className="font-body text-body-md text-ink-muted pt-gutter-sm border-t border-line">
            {t.adminOrderNew.previewHint}
          </p>
        </section>
      </main>
    </div>
  );
}
