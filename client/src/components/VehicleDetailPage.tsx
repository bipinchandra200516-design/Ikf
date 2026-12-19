import React, { useState, useEffect } from 'react';
import { 
  ArrowLeft, MapPin, Phone, 
  Share2, ShieldCheck, ChevronLeft, ChevronRight, Check, AlertCircle,
  Camera, CheckCircle, Send, Car, Truck, Tractor, HardHat, BadgeCheck, X, ZoomIn, Gavel, MessageSquare
} from 'lucide-react';
import { PublicVehicle, DealershipSettings, VehicleCategory } from '../types';
import { fetchPublicVehicleById, fetchSimilarVehicles, submitCustomerEnquiry } from '../services/api';
import { formatPrice, VehicleCard } from './VehicleCard';

interface VehicleDetailPageProps {
  vehicleId: string;
  settings: DealershipSettings;
  onBack: () => void;
  onSelectVehicle: (vehicle: PublicVehicle) => void;
  onEnquire: (vehicle: PublicVehicle) => void;
}

export const VehicleDetailPage: React.FC<VehicleDetailPageProps> = ({
  vehicleId,
  settings,
  onBack,
  onSelectVehicle,
  onEnquire
}) => {
  const [vehicle, setVehicle] = useState<PublicVehicle | null>(null);
  const [similarVehicles, setSimilarVehicles] = useState<PublicVehicle[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeImageIndex, setActiveImageIndex] = useState(0);
  const [copiedShare, setCopiedShare] = useState(false);
  const [lightboxOpen, setLightboxOpen] = useState(false);

  // Bid & Enquiry Form State
  const [actionTab, setActionTab] = useState<'bid' | 'enquiry'>('bid');
  const [bidAmount, setBidAmount] = useState<string>('');
  const [customerName, setCustomerName] = useState<string>('');
  const [customerPhone, setCustomerPhone] = useState<string>('');
  const [customerNotes, setCustomerNotes] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);
  const [enquirySuccess, setEnquirySuccess] = useState<string | null>(null);
  const [enquiryError, setEnquiryError] = useState<string | null>(null);

  useEffect(() => {
    setLoading(true);
    setActiveImageIndex(0);
    setLightboxOpen(false);
    setActionTab('bid');
    setBidAmount('');
    setEnquirySuccess(null);
    setEnquiryError(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });

    Promise.all([
      fetchPublicVehicleById(vehicleId),
      fetchSimilarVehicles(vehicleId)
    ])
      .then(([veh, similar]) => {
        setVehicle(veh);
        setSimilarVehicles(similar);
        if (veh && veh.price > 0) {
          setBidAmount(String(veh.price));
        }
      })
      .catch((err) => {
        console.error('Failed to load vehicle details', err);
      })
      .finally(() => {
        setLoading(false);
      });
  }, [vehicleId]);

  const handleShare = () => {
    if (navigator.share && vehicle) {
      navigator.share({
        title: `${vehicle.make} ${vehicle.model} - AutoHub`,
        text: `Check out this verified ${vehicle.make} ${vehicle.model} (${vehicle.manufacturing_year}) at AutoHub!`,
        url: window.location.href,
      }).catch(() => {});
    } else {
      navigator.clipboard.writeText(window.location.href);
      setCopiedShare(true);
      setTimeout(() => setCopiedShare(false), 2000);
    }
  };

  const handleIncrementBid = (delta: number) => {
    const base = vehicle?.price && vehicle.price > 0 ? vehicle.price : 0;
    const current = Number(bidAmount) || base;
    setBidAmount(String(current + delta));
  };

  const handleEnquirySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setEnquiryError(null);
    setEnquirySuccess(null);

    if (!customerName.trim()) {
      setEnquiryError('Please enter your full name');
      return;
    }
    if (!customerPhone.trim() || customerPhone.trim().length < 8) {
      setEnquiryError('Please enter a valid contact phone number');
      return;
    }

    let numericBid: number | undefined = undefined;
    if (actionTab === 'bid') {
      numericBid = Number(bidAmount);
      if (isNaN(numericBid) || numericBid <= 0) {
        setEnquiryError('Please enter a valid numeric bid amount');
        return;
      }
      if (vehicle && vehicle.price > 0 && numericBid < vehicle.price) {
        setEnquiryError(`Your bid of ₹${numericBid.toLocaleString('en-IN')} cannot be less than ₹${vehicle.price.toLocaleString('en-IN')}`);
        return;
      }
    }

    setSubmitting(true);
    try {
      const res = await submitCustomerEnquiry({
        vehicle_id: vehicle?.id,
        customer_name: customerName,
        phone_number: customerPhone,
        bid_price: numericBid,
        message: customerNotes.trim() || (
          numericBid
            ? `I would like to place a bid of ₹${numericBid.toLocaleString('en-IN')} on ${vehicle?.make} ${vehicle?.model} (${vehicle?.registration_number || ''}). Please register my bid.`
            : `Inquiry for direct purchase of ${vehicle?.make} ${vehicle?.model} (${vehicle?.registration_number || ''}).`
        )
      });

      setEnquirySuccess(
        res.message ||
        (numericBid
          ? `Bid of ₹${numericBid.toLocaleString('en-IN')} placed successfully! Our team will contact you shortly.`
          : 'Your enquiry has been received! Our team will contact you shortly.')
      );
      setCustomerName('');
      setCustomerPhone('');
      setCustomerNotes('');
      if (vehicle && vehicle.price > 0) {
        setBidAmount(String(vehicle.price));
      } else {
        setBidAmount('');
      }
    } catch (err: any) {
      setEnquiryError(err.message || 'Failed to submit. Please try again or call directly.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center py-20">
        <div className="text-center space-y-4">
          <div className="w-12 h-12 border-4 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-slate-500 font-medium text-sm">Loading vehicle records...</p>
        </div>
      </div>
    );
  }

  if (!vehicle) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center py-20 px-4">
        <div className="max-w-md w-full bg-white rounded-3xl p-8 text-center border border-slate-200 shadow-card">
          <AlertCircle className="w-12 h-12 text-rose-500 mx-auto mb-4" />
          <h2 className="text-xl font-heading font-black text-slate-900 mb-2">Vehicle Not Found</h2>
          <p className="text-xs text-slate-500 mb-6">
            The vehicle listing you requested might have been sold or unpublished from the active yard catalogue.
          </p>
          <button
            onClick={onBack}
            className="w-full py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs transition"
          >
            Back to Vehicle Inventory
          </button>
        </div>
      </div>
    );
  }

  const categoryIcons: Record<string, any> = {
    'Own Car': Car,
    'Taxi Car': Car,
    'SCV': Truck,
    'LCV': Truck,
    'HCV': Truck,
    'Tractor': Tractor,
    'CE': HardHat,
  };
  const CategoryIcon = categoryIcons[vehicle.vehicle_category] || Car;

  const images: string[] = (vehicle.images && vehicle.images.length > 0)
    ? vehicle.images.map((img) => img.image_url)
    : (vehicle.primary_image_url ? [vehicle.primary_image_url] : []);

  const yardPhone = vehicle.yard_contact_number || '9848565877';

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 pb-24">
      {/* Top Breadcrumb & Actions Bar */}
      <div className="bg-white border-b border-slate-200/80 sticky top-[72px] z-30 shadow-subtle">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-14 flex items-center justify-between">
          <button
            onClick={onBack}
            className="inline-flex items-center gap-2 text-xs font-bold text-slate-600 hover:text-blue-700 transition"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Inventory</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              onClick={handleShare}
              className="h-9 px-3.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold flex items-center gap-1.5 transition"
            >
              <Share2 className="w-3.5 h-3.5" />
              <span>{copiedShare ? 'Copied Link!' : 'Share'}</span>
            </button>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 sm:pt-8">
        {/* Main Grid: Gallery + Core Info & Action Panel */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left Column: Photo Gallery + Details */}
          <div className="lg:col-span-7 space-y-6">
            {/* Main Showcase Image */}
            <div className="relative aspect-[16/10] sm:aspect-[16/10] bg-slate-900 rounded-3xl overflow-hidden border border-slate-200 shadow-card group">
              {images.length > 0 ? (
                <img
                  src={images[activeImageIndex]}
                  alt={`${vehicle.make} ${vehicle.model}`}
                  onClick={() => setLightboxOpen(true)}
                  onError={(e) => {
                    e.currentTarget.src = 'https://images.unsplash.com/photo-1549399542-7e3f8b79c341?auto=format&fit=crop&w=1000&q=80';
                  }}
                  className="w-full h-full object-cover transition duration-300 cursor-zoom-in"
                />
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center text-slate-500">
                  <Camera className="w-12 h-12 mb-2 stroke-1" />
                  <span className="text-xs font-medium">No inspection photos available</span>
                </div>
              )}

              {/* Prev / Next Gallery Arrows */}
              {images.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={() => setActiveImageIndex((i) => (i - 1 + images.length) % images.length)}
                    className="absolute left-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-black/55 hover:bg-black/80 text-white flex items-center justify-center backdrop-blur-md transition opacity-90 sm:opacity-0 sm:group-hover:opacity-100"
                    aria-label="Previous photo"
                  >
                    <ChevronLeft className="w-5 h-5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveImageIndex((i) => (i + 1) % images.length)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-black/55 hover:bg-black/80 text-white flex items-center justify-center backdrop-blur-md transition opacity-90 sm:opacity-0 sm:group-hover:opacity-100"
                    aria-label="Next photo"
                  >
                    <ChevronRight className="w-5 h-5" />
                  </button>
                </>
              )}

              {/* Zoom Button */}
              {images.length > 0 && (
                <button
                  type="button"
                  onClick={() => setLightboxOpen(true)}
                  className="absolute top-4 right-4 p-2 rounded-full bg-black/55 hover:bg-black/80 text-white backdrop-blur-md transition"
                  aria-label="Zoom photo"
                >
                  <ZoomIn className="w-4 h-4" />
                </button>
              )}

              {/* Verified Badge */}
              <div className="absolute top-4 left-4 flex gap-2">
                <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-slate-900/80 backdrop-blur-md text-white text-[11px] font-bold border border-white/20">
                  <BadgeCheck className="w-3.5 h-3.5 text-blue-400" />
                  Verified Stock
                </span>
                <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-emerald-500/90 text-white text-[11px] font-black uppercase tracking-wider font-mono">
                  {vehicle.vehicle_category}
                </span>
              </div>

              {/* Photo counter pill */}
              {images.length > 1 && (
                <div className="absolute bottom-4 right-4 px-3 py-1 rounded-full bg-black/70 backdrop-blur-md text-white text-xs font-mono font-bold">
                  {activeImageIndex + 1} / {images.length} Photos
                </div>
              )}
            </div>

            {/* Thumbnail Strip */}
            {images.length > 1 && (
              <div className="flex gap-2.5 overflow-x-auto pb-2 scrollbar-thin">
                {images.map((img, idx) => (
                  <button
                    key={idx}
                    onClick={() => setActiveImageIndex(idx)}
                    className={`relative w-20 h-16 rounded-2xl overflow-hidden border-2 shrink-0 transition ${
                      activeImageIndex === idx
                        ? 'border-blue-600 ring-2 ring-blue-600/30'
                        : 'border-slate-200 opacity-70 hover:opacity-100'
                    }`}
                  >
                    <img src={img} alt="thumb" className="w-full h-full object-cover" />
                  </button>
                ))}
              </div>
            )}

            {/* Vehicle Header Mobile-visible */}
            <div className="bg-white rounded-3xl p-6 sm:p-7 border border-slate-200 shadow-card space-y-4">
              <div>
                <div className="flex items-center gap-2 text-xs font-bold text-blue-700 uppercase tracking-wider mb-1">
                  <CategoryIcon className="w-4 h-4" />
                  <span>{vehicle.vehicle_category}</span>
                  <span>•</span>
                  <span>{vehicle.manufacturing_year} Model</span>
                </div>
                <h1 className="font-heading font-black text-2xl sm:text-3xl text-slate-900">
                  {vehicle.make} {vehicle.model}
                </h1>
                {vehicle.variant && (
                  <p className="text-sm font-semibold text-slate-500 mt-0.5">
                    {vehicle.variant}
                  </p>
                )}
              </div>

              {/* Key Highlights Pill Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-3 border-t border-slate-100">
                <div className="p-3 bg-slate-50 rounded-2xl border border-slate-100">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Year</span>
                  <strong className="text-sm font-black text-slate-800">{vehicle.manufacturing_year}</strong>
                </div>
                <div className="p-3 bg-slate-50 rounded-2xl border border-slate-100">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Variant / Spec</span>
                  <strong className="text-sm font-black text-slate-800 truncate block">{vehicle.variant || 'Standard'}</strong>
                </div>
                <div className="p-3 bg-slate-50 rounded-2xl border border-slate-100">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Registration</span>
                  <strong className="text-sm font-black text-slate-800 font-mono">
                    {vehicle.registration_number || 'Available'}
                  </strong>
                </div>
                <div className="p-3 bg-slate-50 rounded-2xl border border-slate-100">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Branch Location</span>
                  <strong className="text-sm font-black text-slate-800 truncate block">
                    {vehicle.branch_location || 'Telangana'}
                  </strong>
                </div>
              </div>
            </div>

            {/* Branch Location Information Card */}
            <div className="bg-gradient-to-br from-slate-900 via-slate-800 to-blue-950 text-white rounded-3xl p-6 sm:p-7 shadow-card space-y-4">
              <div className="flex items-start gap-3.5">
                <div className="w-10 h-10 rounded-2xl bg-blue-500/20 border border-blue-400/30 flex items-center justify-center shrink-0">
                  <MapPin className="w-5 h-5 text-blue-400" />
                </div>
                <div className="flex-1 min-w-0">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-blue-300 block">
                    Designated Regional Branch
                  </span>
                  <h3 className="text-lg font-heading font-black text-white mt-0.5">
                    {vehicle.branch_location} Branch
                  </h3>
                  <p className="text-xs text-slate-200 mt-2 leading-relaxed">
                    Buyers are invited to physically inspect the unit at our <strong>{vehicle.branch_location} branch</strong> in Telangana. Verify engine serials, chassis embossing, and tire condition prior to finalizing settlement.
                  </p>

                  <div className="mt-4 pt-3 border-t border-white/15 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                        Sales Team Direct Contact
                      </span>
                      <strong className="text-sm font-mono text-emerald-400 font-black">
                        📞 {yardPhone}
                      </strong>
                    </div>

                    <a
                      href={`tel:${yardPhone}`}
                      className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center gap-1.5 shadow-sm transition"
                    >
                      <Phone className="w-3.5 h-3.5" />
                      <span>Call Sales Team</span>
                    </a>
                  </div>
                </div>
              </div>
            </div>

            {/* Verified Specifications */}
            <div className="bg-white rounded-3xl p-6 sm:p-7 border border-slate-200 shadow-card space-y-4">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-emerald-600" />
                <h3 className="font-heading font-black text-lg text-slate-900">
                  Verified Technical Specifications
                </h3>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="p-3.5 bg-slate-50 rounded-2xl border border-slate-200/80">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-0.5">
                    Chassis Identification
                  </span>
                  <strong className="font-mono text-slate-800 text-xs">
                    {vehicle.chassis_number || 'Verified on Yard Log'}
                  </strong>
                </div>

                <div className="p-3.5 bg-slate-50 rounded-2xl border border-slate-200/80">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-0.5">
                    Engine Serial Number
                  </span>
                  <strong className="font-mono text-slate-800 text-xs">
                    {vehicle.engine_number || 'Available on physical check'}
                  </strong>
                </div>

                <div className="p-3.5 bg-slate-50 rounded-2xl border border-slate-200/80">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-0.5">
                    Category Type
                  </span>
                  <strong className="text-slate-800 text-xs">{vehicle.vehicle_category}</strong>
                </div>

                <div className="p-3.5 bg-slate-50 rounded-2xl border border-slate-200/80">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-0.5">
                    Physical Yard Stock Status
                  </span>
                  <strong className="text-emerald-700 text-xs flex items-center gap-1">
                    <Check className="w-3 h-3" /> Ready for Inspection
                  </strong>
                </div>
              </div>

              {vehicle.public_description && (
                <div className="mt-4 pt-3 border-t border-slate-100 text-xs text-slate-600 leading-relaxed">
                  <p>{vehicle.public_description}</p>
                </div>
              )}
            </div>
          </div>

          {/* Right Column: Pricing & Direct Yard Purchase / Enquiry */}
          <div className="lg:col-span-5 space-y-6">
            {/* Price Box */}
            <div className="bg-white rounded-3xl p-6 sm:p-7 border border-slate-200 shadow-card space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-black uppercase tracking-wider text-amber-900 bg-amber-50 px-3 py-1 rounded-full border border-amber-200/80">
                  {vehicle.price_label && vehicle.price_label !== 'NA' ? vehicle.price_label : 'Price'}
                </span>
                <span className="text-xs font-bold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-full flex items-center gap-1">
                  <Check className="w-3.5 h-3.5" /> Available
                </span>
              </div>

              <div>
                <div className="font-heading font-black text-3xl sm:text-4xl text-slate-900">
                  {formatPrice(vehicle.price)}
                </div>
                <p className="text-xs text-slate-500 font-medium mt-1">
                  {vehicle.price > 0
                    ? 'Available for bidding and direct purchase upon physical inspection.'
                    : 'Price is kept as NA — submit your bid offer or send an enquiry below.'}
                </p>
              </div>
            </div>

            {/* Place a Bid & Direct Enquiry Box */}
            <div id="enquiry-section" className="bg-[#0B192C] text-white rounded-3xl p-6 sm:p-7 shadow-2xl border border-slate-800 space-y-5">
              <div className="flex items-center justify-between border-b border-white/10 pb-4">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-emerald-500/20 flex items-center justify-center">
                    {actionTab === 'bid' ? (
                      <Gavel className="w-5 h-5 text-emerald-400" />
                    ) : (
                      <Phone className="w-5 h-5 text-emerald-400" />
                    )}
                  </div>
                  <div>
                    <h3 className="font-heading font-black text-base text-white">
                      {actionTab === 'bid' ? 'Place Your Bid Offer' : 'Direct Purchase & Enquiry'}
                    </h3>
                    <p className="text-[10px] text-slate-400">
                      {actionTab === 'bid'
                        ? 'Submit your quote directly to our team'
                        : 'Connect directly with our branch team'}
                    </p>
                  </div>
                </div>

                <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-md bg-emerald-500 text-white font-mono">
                  Available
                </span>
              </div>

              {/* Action Tab Switcher: Bid vs Enquiry */}
              <div className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-slate-900/90 border border-white/10">
                <button
                  type="button"
                  onClick={() => {
                    setActionTab('bid');
                    setEnquiryError(null);
                  }}
                  className={`py-2.5 px-3 rounded-xl text-xs font-black flex items-center justify-center gap-1.5 transition ${
                    actionTab === 'bid'
                      ? 'bg-gradient-to-r from-emerald-500 to-teal-500 text-white shadow-md'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <Gavel className="w-3.5 h-3.5" />
                  <span>Place a Bid</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActionTab('enquiry');
                    setEnquiryError(null);
                  }}
                  className={`py-2.5 px-3 rounded-xl text-xs font-black flex items-center justify-center gap-1.5 transition ${
                    actionTab === 'enquiry'
                      ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-md'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                  <span>Send Enquiry</span>
                </button>
              </div>

              {/* Direct Branch Hotline */}
              <a
                href={`tel:${yardPhone}`}
                className="w-full h-11 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-white font-bold text-xs tracking-wider transition active:scale-98 flex items-center justify-center gap-2"
              >
                <Phone className="w-4 h-4 text-emerald-400" />
                <span>Call Direct Hotline: {yardPhone}</span>
              </a>

              {enquirySuccess ? (
                <div className="p-5 bg-emerald-950/80 border border-emerald-500/40 rounded-2xl text-center space-y-3">
                  <CheckCircle className="w-10 h-10 text-emerald-400 mx-auto" />
                  <h4 className="font-bold text-white text-base">
                    {actionTab === 'bid' ? 'Bid Submitted!' : 'Enquiry Received!'}
                  </h4>
                  <p className="text-xs text-emerald-200 leading-relaxed">{enquirySuccess}</p>
                  <button
                    type="button"
                    onClick={() => setEnquirySuccess(null)}
                    className="text-xs font-bold text-cyan-300 hover:underline pt-2 block mx-auto"
                  >
                    Submit another {actionTab === 'bid' ? 'bid' : 'enquiry'}
                  </button>
                </div>
              ) : (
                <form onSubmit={handleEnquirySubmit} className="space-y-4">
                  {enquiryError && (
                    <div className="p-3 bg-rose-950/90 border border-rose-500/60 rounded-xl text-rose-300 text-xs flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      <span>{enquiryError}</span>
                    </div>
                  )}

                  {/* Bid Amount Section */}
                  {actionTab === 'bid' && (
                    <div className="p-4 rounded-2xl bg-slate-900/90 border border-emerald-500/30 space-y-3">
                      <div className="flex items-center justify-between">
                        <label className="text-[11px] font-bold uppercase tracking-wider text-emerald-300">
                          Your Bid Amount (₹) <span className="text-rose-400">*</span>
                        </label>
                        {bidAmount && Number(bidAmount) > 0 && (
                          <span className="text-xs font-black font-mono text-emerald-400">
                            ₹{Number(bidAmount).toLocaleString('en-IN')}
                          </span>
                        )}
                      </div>

                      <div className="relative">
                        <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 font-bold text-sm">₹</span>
                        <input
                          type="number"
                          required
                          min={vehicle.price > 0 ? vehicle.price : 1}
                          step={500}
                          placeholder={vehicle.price > 0 ? String(vehicle.price) : 'Enter your bid amount'}
                          value={bidAmount}
                          onChange={(e) => setBidAmount(e.target.value)}
                          className="w-full h-11 pl-8 pr-3.5 bg-slate-800 border border-slate-700 rounded-xl text-white text-sm font-mono font-bold placeholder:text-slate-500 placeholder:font-sans focus:outline-none focus:border-emerald-400"
                        />
                      </div>

                      <div className="flex flex-wrap gap-1.5">
                        {[
                          { label: '+₹10k', val: 10000 },
                          { label: '+₹25k', val: 25000 },
                          { label: '+₹50k', val: 50000 },
                          { label: '+₹1L', val: 100000 },
                        ].map((inc) => (
                          <button
                            key={inc.val}
                            type="button"
                            onClick={() => handleIncrementBid(inc.val)}
                            className="px-2.5 py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/30 border border-emerald-500/30 text-emerald-300 text-[11px] font-bold transition active:scale-95"
                          >
                            {inc.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Buyer Name & Phone */}
                  <div className="space-y-2.5">
                    <div>
                      <input
                        type="text"
                        required
                        placeholder="Your Full Name"
                        value={customerName}
                        onChange={(e) => setCustomerName(e.target.value)}
                        className="w-full h-11 px-3.5 bg-slate-800/90 border border-slate-700 rounded-xl text-white text-xs placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
                      />
                    </div>
                    <div>
                      <input
                        type="tel"
                        required
                        placeholder="Your Contact Phone Number"
                        value={customerPhone}
                        onChange={(e) => setCustomerPhone(e.target.value)}
                        className="w-full h-11 px-3.5 bg-slate-800/90 border border-slate-700 rounded-xl text-white text-xs placeholder:text-slate-500 focus:outline-none focus:border-cyan-400 font-mono"
                      />
                    </div>
                    <div>
                      <textarea
                        rows={2}
                        placeholder="Notes or preferred inspection date..."
                        value={customerNotes}
                        onChange={(e) => setCustomerNotes(e.target.value)}
                        className="w-full p-3 bg-slate-800/90 border border-slate-700 rounded-xl text-white text-xs placeholder:text-slate-500 focus:outline-none focus:border-cyan-400 resize-none"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={submitting}
                    className={`w-full h-12 rounded-xl text-white font-black text-xs uppercase tracking-wider transition shadow-lg active:scale-98 disabled:opacity-50 flex items-center justify-center gap-2 ${
                      actionTab === 'bid'
                        ? 'bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 shadow-emerald-500/20'
                        : 'bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 shadow-blue-500/20'
                    }`}
                  >
                    {submitting ? (
                      <span>{actionTab === 'bid' ? 'Submitting Bid...' : 'Sending Enquiry...'}</span>
                    ) : actionTab === 'bid' ? (
                      <>
                        <Gavel className="w-4 h-4" />
                        <span>Submit Bid Offer</span>
                      </>
                    ) : (
                      <>
                        <Send className="w-4 h-4" />
                        <span>Send Direct Enquiry</span>
                      </>
                    )}
                  </button>
                </form>
              )}
            </div>
          </div>
        </div>

        {/* Similar Vehicles Grid */}
        {similarVehicles.length > 0 && (
          <div className="mt-16 sm:mt-20 pt-10 border-t border-slate-200">
            <div className="flex items-end justify-between mb-8">
              <div>
                <span className="text-xs font-black uppercase tracking-wider text-blue-700 block mb-1">
                  More Options in {vehicle.vehicle_category}
                </span>
                <h3 className="text-2xl sm:text-3xl font-black text-slate-900 font-heading">
                  Similar Available Units
                </h3>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {similarVehicles.map((sim) => (
                <VehicleCard
                  key={sim.id}
                  vehicle={sim}
                  onViewDetails={onSelectVehicle}
                  onEnquire={onEnquire}
                />
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Floating Bottom Action Bar for Mobile View */}
      <div className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur-xl border-t border-slate-200 p-3 shadow-sheet flex items-center justify-between gap-3">
        <div>
          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
            Price
          </span>
          <strong className="font-heading font-black text-lg text-slate-900 leading-tight">
            {formatPrice(vehicle.price)}
          </strong>
        </div>

        <a
          href="#enquiry-section"
          className="h-11 px-5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs flex items-center gap-2 shadow-md active:scale-95"
        >
          <Gavel className="w-4 h-4" />
          <span>Place Bid / Enquire</span>
        </a>
      </div>

      {/* Photo Lightbox Modal */}
      {lightboxOpen && images.length > 0 && (
        <div
          className="fixed inset-0 z-50 bg-black/95 flex items-center justify-center p-4"
          onClick={() => setLightboxOpen(false)}
        >
          <button
            type="button"
            onClick={() => setLightboxOpen(false)}
            className="absolute top-4 right-4 p-2.5 rounded-full bg-white/10 hover:bg-white/20 text-white transition"
            aria-label="Close lightbox"
          >
            <X className="w-6 h-6" />
          </button>

          {images.length > 1 && (
            <>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setActiveImageIndex((i) => (i - 1 + images.length) % images.length);
                }}
                className="absolute left-3 sm:left-6 p-3 rounded-full bg-white/10 hover:bg-white/20 text-white transition"
                aria-label="Previous image"
              >
                <ChevronLeft className="w-6 h-6" />
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setActiveImageIndex((i) => (i + 1) % images.length);
                }}
                className="absolute right-3 sm:right-6 p-3 rounded-full bg-white/10 hover:bg-white/20 text-white transition"
                aria-label="Next image"
              >
                <ChevronRight className="w-6 h-6" />
              </button>
            </>
          )}

          <img
            src={images[activeImageIndex]}
            alt={`${vehicle.make} ${vehicle.model}`}
            onClick={(e) => e.stopPropagation()}
            className="max-w-full max-h-[88vh] object-contain rounded-xl shadow-2xl"
          />

          <div className="absolute bottom-5 left-1/2 -translate-x-1/2 px-4 py-1.5 rounded-full bg-black/70 text-white text-xs font-mono font-bold">
            {activeImageIndex + 1} / {images.length}
          </div>
        </div>
      )}
    </div>
  );
};
