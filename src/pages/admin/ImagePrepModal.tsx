import { useEffect, useRef, useState } from 'react';
import { Check, Crop, Maximize2, Minimize2, Sparkles, X } from 'lucide-react';
import {
  drawPreparedImage,
  getTargetDimensions,
  loadImageElement,
  renderCanvasToFile,
  type FrameAspect,
  type FrameBackdrop,
  type ImagePrepOptions,
  type PrepMode,
} from '../../utils/imageOptimizer';

interface ImagePrepModalProps {
  file: File;
  onConfirm: (optimizedFile: File) => void;
  onCancel: () => void;
}

const MODE_LABELS: Array<{ id: PrepMode; label: string; desc: string }> = [
  {
    id: 'contain_frame',
    label: 'Cadre complet (0% perdu)',
    desc: 'Adapte toute la photo au format du site sans couper aucune partie.',
  },
  {
    id: 'full',
    label: 'Format original redimensionné',
    desc: 'Réduit simplement le poids et la résolution tout en gardant les proportions d’origine.',
  },
  {
    id: 'crop',
    label: 'Recadrer & zoomer',
    desc: 'Choisissez exactement la zone visible et le format cible.',
  },
];

const ASPECTS: Array<{ id: FrameAspect; label: string }> = [
  { id: '16:10', label: '16:10 (Galerie / Blog)' },
  { id: '16:9', label: '16:9 (Bannière)' },
  { id: '4:3', label: '4:3 (Carte standard)' },
  { id: '1:1', label: '1:1 (Carré / Logo)' },
];

export function ImagePrepModal({ file, onConfirm, onCancel }: ImagePrepModalProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [imgEl, setImgEl] = useState<HTMLImageElement | null>(null);
  const [processing, setProcessing] = useState(false);

  const [options, setOptions] = useState<ImagePrepOptions>({
    mode: 'contain_frame',
    aspect: '16:10',
    zoom: 1,
    offsetX: 0,
    offsetY: 0,
    bgStyle: 'blur',
  });

  useEffect(() => {
    let active = true;
    loadImageElement(file)
      .then((img) => {
        if (!active) return;
        setImgEl(img);
        // Smart default: if image already roughly matches landscape, full or contain works great
        if (Math.abs(img.naturalWidth - img.naturalHeight) < 80) {
          setOptions((prev) => ({ ...prev, aspect: '1:1' }));
        }
      })
      .catch(() => {
        if (active) onConfirm(file);
      });
    return () => {
      active = false;
    };
  }, [file, onConfirm]);

  useEffect(() => {
    if (!imgEl || !canvasRef.current) return;
    drawPreparedImage(canvasRef.current, imgEl, options);
  }, [imgEl, options]);

  const targetDims = imgEl
    ? getTargetDimensions(imgEl.naturalWidth, imgEl.naturalHeight, options)
    : null;

  const handleConfirm = async () => {
    if (!imgEl) {
      onConfirm(file);
      return;
    }
    setProcessing(true);
    try {
      const optimized = await renderCanvasToFile(imgEl, file, options);
      onConfirm(optimized);
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Adapter et optimiser la photo avant envoi"
      className="fixed inset-0 z-[60] bg-slate-950/80 flex items-center justify-center p-4"
    >
      <div className="bg-white border border-slate-200 rounded-2xl max-w-3xl w-full max-h-[92vh] overflow-y-auto shadow-2xl">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <Crop className="w-4 h-4 text-[#1B6B4A]" />
            <div>
              <h2 className="font-serif text-lg font-semibold text-[#0F3460]">
                Ajuster le format et réduire la taille de l’image
              </h2>
              {imgEl && (
                <p className="text-xs text-slate-500 tabular-nums">
                  Source : {imgEl.naturalWidth} × {imgEl.naturalHeight} px (
                  {Math.max(1, Math.round(file.size / 1024))} Ko)
                  {targetDims ? ` → Sortie : ${targetDims.width} × ${targetDims.height} px` : ''}
                </p>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Annuler l'envoi"
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {/* Live Canvas Preview */}
          <div className="rounded-xl bg-slate-900/95 border border-slate-200 p-3 flex items-center justify-center min-h-[220px] max-h-[42vh] overflow-hidden">
            {imgEl ? (
              <canvas
                ref={canvasRef}
                className="max-w-full max-h-[38vh] rounded-lg shadow-md object-contain"
              />
            ) : (
              <p className="text-xs text-slate-300">Chargement de l’aperçu...</p>
            )}
          </div>

          {/* Mode Selection */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {MODE_LABELS.map((m) => {
              const active = options.mode === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setOptions({ ...options, mode: m.id })}
                  className={`text-left rounded-xl border p-3 transition-colors cursor-pointer ${
                    active
                      ? 'border-[#1B6B4A] bg-[#E8F3EE]/60'
                      : 'border-slate-200 bg-[#F8FAFC] hover:border-slate-300'
                  }`}
                >
                  <p className="text-xs font-semibold text-[#0F3460] flex items-center gap-1.5">
                    {m.id === 'contain_frame' && <Minimize2 className="w-3.5 h-3.5 text-[#1B6B4A]" />}
                    {m.id === 'full' && <Sparkles className="w-3.5 h-3.5 text-[#D97706]" />}
                    {m.id === 'crop' && <Maximize2 className="w-3.5 h-3.5 text-[#0F3460]" />}
                    <span>{m.label}</span>
                  </p>
                  <p className="text-[11px] text-slate-600 mt-1 leading-snug">{m.desc}</p>
                </button>
              );
            })}
          </div>

          {/* Aspect Ratio + Controls */}
          {options.mode !== 'full' && (
            <div className="bg-[#F8FAFC] border border-slate-200 rounded-xl p-4 space-y-4">
              <div className="space-y-1.5">
                <p className="text-xs font-semibold text-[#0F3460]">Format d’affichage souhaité</p>
                <div className="flex flex-wrap gap-2">
                  {ASPECTS.map((a) => (
                    <button
                      key={a.id}
                      type="button"
                      onClick={() => setOptions({ ...options, aspect: a.id })}
                      className={`rounded-lg px-3 py-1.5 text-xs font-medium border transition-colors cursor-pointer ${
                        options.aspect === a.id
                          ? 'bg-[#0F3460] text-white border-[#0F3460]'
                          : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      {a.label}
                    </button>
                  ))}
                </div>
              </div>

              {options.mode === 'contain_frame' && (
                <div className="space-y-1.5">
                  <p className="text-xs font-semibold text-[#0F3460]">Arrière-plan d’adaptation</p>
                  <div className="flex flex-wrap gap-2">
                    {(
                      [
                        { id: 'blur', label: 'Flou harmonisé (Recommandé)' },
                        { id: 'navy', label: 'Fond bleu nuit OSEF' },
                        { id: 'white', label: 'Fond blanc (pour logos)' },
                      ] as Array<{ id: FrameBackdrop; label: string }>
                    ).map((bg) => (
                      <button
                        key={bg.id}
                        type="button"
                        onClick={() => setOptions({ ...options, bgStyle: bg.id })}
                        className={`rounded-lg px-3 py-1.5 text-xs font-medium border transition-colors cursor-pointer ${
                          options.bgStyle === bg.id
                            ? 'bg-[#1B6B4A] text-white border-[#1B6B4A]'
                            : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                        }`}
                      >
                        {bg.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {options.mode === 'crop' && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Zoom ({options.zoom.toFixed(1)}×)
                    </label>
                    <input
                      type="range"
                      min="1"
                      max="2.5"
                      step="0.05"
                      value={options.zoom}
                      onChange={(e) => setOptions({ ...options, zoom: Number(e.target.value) })}
                      className="w-full accent-[#0F3460]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Position horizontale
                    </label>
                    <input
                      type="range"
                      min="-100"
                      max="100"
                      value={options.offsetX}
                      onChange={(e) => setOptions({ ...options, offsetX: Number(e.target.value) })}
                      className="w-full accent-[#0F3460]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Position verticale
                    </label>
                    <input
                      type="range"
                      min="-100"
                      max="100"
                      value={options.offsetY}
                      onChange={(e) => setOptions({ ...options, offsetY: Number(e.target.value) })}
                      className="w-full accent-[#0F3460]"
                    />
                  </div>
                </div>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-end gap-3 pt-2 border-t border-slate-200">
            <button
              type="button"
              onClick={onCancel}
              className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Annuler
            </button>
            <button
              type="button"
              disabled={processing}
              onClick={handleConfirm}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#1B6B4A] px-5 py-2 text-xs font-semibold text-white hover:bg-[#15573C] cursor-pointer disabled:opacity-60"
            >
              <Check className="w-4 h-4" />
              {processing ? 'Optimisation...' : 'Valider et envoyer la photo'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
