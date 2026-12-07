import { Calculator, Trash2, X } from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import { PricingSettings } from '../types/catalog';
import { formatBRL } from '../utils/pricing';

const MACHINE_CALC_STORAGE_KEY = 'criar-studio-machine-calc';

interface MachineCalcPreset {
  label: string;
  hours: string;
}

const LIFE_PRESETS: MachineCalcPreset[] = [
  { label: 'Leve · 6.000h', hours: '6000' },
  { label: 'Moderado · 4.000h', hours: '4000' },
  { label: 'Intenso · 2.500h', hours: '2500' },
];

interface AdminPricingViewProps {
  settings: PricingSettings;
  productCount: number;
  autoAdjustedCount: number;
  manualCount: number;
  onSaveSettings: (next: PricingSettings) => Promise<number>;
  onDeleteAllProducts: () => Promise<void>;
  onClose: () => void;
}

export function AdminPricingView({
  settings,
  productCount,
  autoAdjustedCount,
  manualCount,
  onSaveSettings,
  onDeleteAllProducts,
  onClose,
}: AdminPricingViewProps) {
  const [plaPerKg, setPlaPerKg] = useState(String(settings.plaPerKg));
  const [petgPerKg, setPetgPerKg] = useState(String(settings.petgPerKg));
  const [cuiabaKwhRate, setCuiabaKwhRate] = useState(
    String(settings.cuiabaKwhRate),
  );
  const [printerWatts, setPrinterWatts] = useState(
    String(settings.printerWatts),
  );
  const [machinePerHour, setMachinePerHour] = useState(
    String(settings.machinePerHour),
  );
  const [errorRatePercent, setErrorRatePercent] = useState(
    String(settings.errorRatePercent),
  );
  const [marginPercent, setMarginPercent] = useState(
    String(settings.marginPercent),
  );
  const [packaging, setPackaging] = useState(String(settings.packaging));
  const [machinePrice, setMachinePrice] = useState<string>(() => {
    try {
      const saved = window.localStorage.getItem(MACHINE_CALC_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed?.machinePrice) return String(parsed.machinePrice);
      }
    } catch {
      // Ignore storage read error
    }
    return '3920';
  });
  const [lifeHours, setLifeHours] = useState<string>(() => {
    try {
      const saved = window.localStorage.getItem(MACHINE_CALC_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed?.lifeHours) return String(parsed.lifeHours);
      }
    } catch {
      // Ignore storage read error
    }
    return '4000';
  });
  const [maintenancePerHour, setMaintenancePerHour] = useState<string>(() => {
    try {
      const saved = window.localStorage.getItem(MACHINE_CALC_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed?.maintenancePerHour) return String(parsed.maintenancePerHour);
      }
    } catch {
      // Ignore storage read error
    }
    return '0.32';
  });
  const [status, setStatus] = useState('');
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [isBusy, setIsBusy] = useState(false);

  useEffect(() => {
    setPlaPerKg(String(settings.plaPerKg));
    setPetgPerKg(String(settings.petgPerKg));
    setCuiabaKwhRate(String(settings.cuiabaKwhRate));
    setPrinterWatts(String(settings.printerWatts));
    setMachinePerHour(String(settings.machinePerHour));
    setErrorRatePercent(String(settings.errorRatePercent));
    setMarginPercent(String(settings.marginPercent));
    setPackaging(String(settings.packaging));
  }, [settings]);

  const parseNum = (val: string, fallback: number): number => {
    const n = Number(val.replace(',', '.').trim());
    return Number.isFinite(n) && n >= 0 ? n : fallback;
  };

  useEffect(() => {
    try {
      window.localStorage.setItem(
        MACHINE_CALC_STORAGE_KEY,
        JSON.stringify({ machinePrice, lifeHours, maintenancePerHour }),
      );
    } catch {
      // Ignore storage write error
    }
  }, [machinePrice, lifeHours, maintenancePerHour]);

  const machineCalc = useMemo(() => {
    const priceVal = parseNum(machinePrice, 0);
    const hoursVal = Math.max(1, parseNum(lifeHours, 4000));
    const maintVal = parseNum(maintenancePerHour, 0);
    const depreciationPerHour = priceVal / hoursVal;
    const totalPerHour = depreciationPerHour + maintVal;
    return {
      depreciationPerHour: Math.round(depreciationPerHour * 100) / 100,
      maintenancePerHour: Math.round(maintVal * 100) / 100,
      totalPerHour: Math.round(totalPerHour * 100) / 100,
    };
  }, [machinePrice, lifeHours, maintenancePerHour]);

  const syncMachineWearFromCalc = (
    nextPrice: string,
    nextLife: string,
    nextMaint: string,
  ) => {
    const p = parseNum(nextPrice, 0);
    const h = Math.max(1, parseNum(nextLife, 4000));
    const m = parseNum(nextMaint, 0);
    const total = Math.round((p / h + m) * 100) / 100;
    setMachinePerHour(total.toFixed(2));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsBusy(true);
    setStatus('Salvando preços...');
    try {
      const updatedCount = await onSaveSettings({
        plaPerKg: parseNum(plaPerKg, 120),
        petgPerKg: parseNum(petgPerKg, 145),
        cuiabaKwhRate: parseNum(cuiabaKwhRate, 1.05),
        printerWatts: parseNum(printerWatts, 150),
        machinePerHour: parseNum(machinePerHour, 1.3),
        errorRatePercent: parseNum(errorRatePercent, 10),
        marginPercent: parseNum(marginPercent, 60),
        packaging: parseNum(packaging, 2),
      });
      setStatus(
        updatedCount > 0
          ? `Preços salvos! ${updatedCount} ${updatedCount === 1 ? 'anúncio reajustado' : 'anúncios reajustados'} automaticamente.`
          : 'Preços salvos!',
      );
    } catch (err) {
      setStatus(err instanceof Error ? err.message : 'Erro ao salvar preços.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleClearAll = async () => {
    if (!confirmClearAll) {
      setConfirmClearAll(true);
      return;
    }
    setIsBusy(true);
    setStatus('Apagando anúncios...');
    try {
      await onDeleteAllProducts();
      setConfirmClearAll(false);
      setStatus('Todos os anúncios foram apagados.');
    } catch (err) {
      setStatus(
        err instanceof Error ? err.message : 'Erro ao apagar anúncios.',
      );
    } finally {
      setIsBusy(false);
    }
  };

  const inputClass =
    'w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-sm font-mono-num text-zinc-900 dark:text-zinc-50 focus:outline-none focus:border-zinc-900 dark:focus:border-zinc-100';

  return (
    <section className="max-w-xl mx-auto space-y-6 pb-24">
      <div className="flex items-center justify-between gap-4 pb-4 border-b border-zinc-200 dark:border-zinc-800">
        <h2 className="text-xl sm:text-2xl font-bold text-zinc-900 dark:text-zinc-50">
          Preços e custos
        </h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="Fechar"
          className="min-w-[44px] min-h-[44px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-50 flex items-center justify-center hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <form
        onSubmit={handleSave}
        className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-5 sm:p-6 space-y-4"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label
              htmlFor="pricing-pla"
              className="block text-xs font-medium text-zinc-600 dark:text-zinc-400"
            >
              Filamento PLA (R$ por kg)
            </label>
            <input
              id="pricing-pla"
              type="number"
              step="0.01"
              min="0"
              value={plaPerKg}
              onChange={(e) => setPlaPerKg(e.target.value)}
              className={inputClass}
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="pricing-petg"
              className="block text-xs font-medium text-zinc-600 dark:text-zinc-400"
            >
              Filamento PETG (R$ por kg)
            </label>
            <input
              id="pricing-petg"
              type="number"
              step="0.01"
              min="0"
              value={petgPerKg}
              onChange={(e) => setPetgPerKg(e.target.value)}
              className={inputClass}
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="pricing-kwh"
              className="block text-xs font-medium text-zinc-600 dark:text-zinc-400"
            >
              Energia em Cuiabá (R$ por kWh)
            </label>
            <input
              id="pricing-kwh"
              type="number"
              step="0.01"
              min="0"
              value={cuiabaKwhRate}
              onChange={(e) => setCuiabaKwhRate(e.target.value)}
              className={inputClass}
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="pricing-watts"
              className="block text-xs font-medium text-zinc-600 dark:text-zinc-400"
            >
              Consumo da impressora (Watts)
            </label>
            <input
              id="pricing-watts"
              type="number"
              step="10"
              min="0"
              value={printerWatts}
              onChange={(e) => setPrinterWatts(e.target.value)}
              className={inputClass}
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="pricing-machine"
              className="block text-xs font-medium text-zinc-600 dark:text-zinc-400"
            >
              Máquina e desgaste (R$ por hora)
            </label>
            <input
              id="pricing-machine"
              type="number"
              step="0.01"
              min="0"
              value={machinePerHour}
              onChange={(e) => setMachinePerHour(e.target.value)}
              className={inputClass}
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="pricing-error"
              className="block text-xs font-medium text-zinc-600 dark:text-zinc-400"
            >
              Taxa de erros / perdas (%)
            </label>
            <input
              id="pricing-error"
              type="number"
              step="1"
              min="0"
              value={errorRatePercent}
              onChange={(e) => setErrorRatePercent(e.target.value)}
              className={inputClass}
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="pricing-margin"
              className="block text-xs font-medium text-zinc-600 dark:text-zinc-400"
            >
              Margem de lucro (%)
            </label>
            <input
              id="pricing-margin"
              type="number"
              step="1"
              min="0"
              value={marginPercent}
              onChange={(e) => setMarginPercent(e.target.value)}
              className={inputClass}
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="pricing-packaging"
              className="block text-xs font-medium text-zinc-600 dark:text-zinc-400"
            >
              Embalagem (R$)
            </label>
            <input
              id="pricing-packaging"
              type="number"
              step="0.01"
              min="0"
              value={packaging}
              onChange={(e) => setPackaging(e.target.value)}
              className={inputClass}
            />
          </div>
        </div>

        {/* Calculadora de desgaste pelo valor da máquina */}
        <div className="p-4 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 space-y-3">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2 text-xs font-semibold text-zinc-800 dark:text-zinc-200">
              <Calculator className="w-4 h-4 text-zinc-500" />
              <span>Ajustar desgaste pelo valor da máquina</span>
            </div>
            {Math.abs(parseNum(machinePerHour, 0) - machineCalc.totalPerHour) >= 0.01 && (
              <button
                type="button"
                onClick={() =>
                  setMachinePerHour(machineCalc.totalPerHour.toFixed(2))
                }
                className="min-h-[30px] px-2.5 py-1 rounded-lg bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-[11px] font-semibold hover:opacity-90 transition-opacity"
              >
                Aplicar {formatBRL(machineCalc.totalPerHour)}/h
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1">
              <label
                htmlFor="calc-machine-price"
                className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400"
              >
                Valor da máquina (R$)
              </label>
              <input
                id="calc-machine-price"
                type="number"
                step="10"
                min="0"
                value={machinePrice}
                onChange={(e) => {
                  const val = e.target.value;
                  setMachinePrice(val);
                  syncMachineWearFromCalc(val, lifeHours, maintenancePerHour);
                }}
                className="w-full min-h-[40px] px-3 py-1.5 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs font-mono-num text-zinc-900 dark:text-zinc-50 focus:outline-none focus:border-zinc-900 dark:focus:border-zinc-100"
              />
            </div>

            <div className="space-y-1">
              <label
                htmlFor="calc-life-hours"
                className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400"
              >
                Vida útil estimada (horas)
              </label>
              <input
                id="calc-life-hours"
                type="number"
                step="100"
                min="100"
                value={lifeHours}
                onChange={(e) => {
                  const val = e.target.value;
                  setLifeHours(val);
                  syncMachineWearFromCalc(machinePrice, val, maintenancePerHour);
                }}
                className="w-full min-h-[40px] px-3 py-1.5 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs font-mono-num text-zinc-900 dark:text-zinc-50 focus:outline-none focus:border-zinc-900 dark:focus:border-zinc-100"
              />
            </div>

            <div className="space-y-1">
              <label
                htmlFor="calc-maintenance"
                className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400"
              >
                Reserva manutenção (R$/h)
              </label>
              <input
                id="calc-maintenance"
                type="number"
                step="0.01"
                min="0"
                value={maintenancePerHour}
                onChange={(e) => {
                  const val = e.target.value;
                  setMaintenancePerHour(val);
                  syncMachineWearFromCalc(machinePrice, lifeHours, val);
                }}
                className="w-full min-h-[40px] px-3 py-1.5 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs font-mono-num text-zinc-900 dark:text-zinc-50 focus:outline-none focus:border-zinc-900 dark:focus:border-zinc-100"
              />
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 flex-wrap pt-1">
            <div className="flex items-center gap-1.5 flex-wrap">
              {LIFE_PRESETS.map((preset) => {
                const active = lifeHours === preset.hours;
                return (
                  <button
                    key={preset.hours}
                    type="button"
                    onClick={() => {
                      setLifeHours(preset.hours);
                      syncMachineWearFromCalc(
                        machinePrice,
                        preset.hours,
                        maintenancePerHour,
                      );
                    }}
                    className={`min-h-[28px] px-2.5 py-1 rounded-md text-[11px] font-medium border transition-colors ${
                      active
                        ? 'bg-zinc-900 text-white border-zinc-900 dark:bg-zinc-100 dark:text-zinc-900 dark:border-zinc-100'
                        : 'bg-white dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300 border-zinc-200 dark:border-zinc-800 hover:border-zinc-400 dark:hover:border-zinc-600'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>

            <p className="text-[11px] font-mono-num text-zinc-600 dark:text-zinc-300">
              Depreciação: {formatBRL(machineCalc.depreciationPerHour)}/h ·
              Manutenção: {formatBRL(machineCalc.maintenancePerHour)}/h ·{' '}
              <strong className="text-zinc-900 dark:text-zinc-50">
                Total: {formatBRL(machineCalc.totalPerHour)}/h
              </strong>
            </p>
          </div>
        </div>

        {productCount > 0 && (
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            {autoAdjustedCount}{' '}
            {autoAdjustedCount === 1 ? 'anúncio terá' : 'anúncios terão'} o
            preço recalculado ao salvar
            {manualCount > 0
              ? ` · ${manualCount} com preço fixo editado ${manualCount === 1 ? 'será mantido' : 'serão mantidos'}`
              : ''}
            .
          </p>
        )}

        {status && (
          <p className="text-sm font-medium text-emerald-600 dark:text-emerald-400">
            {status}
          </p>
        )}

        <button
          type="submit"
          disabled={isBusy}
          className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-zinc-900 hover:bg-zinc-800 dark:bg-zinc-100 dark:hover:bg-zinc-200 dark:text-zinc-900 disabled:opacity-60 text-white text-sm font-semibold transition-colors"
        >
          Salvar preços
        </button>
      </form>

      <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-5 sm:p-6 space-y-3">
        <button
          type="button"
          disabled={isBusy || productCount === 0}
          onClick={handleClearAll}
          className={`w-full min-h-[48px] px-4 py-2.5 rounded-xl text-sm font-medium flex items-center justify-center gap-2 transition-colors disabled:opacity-50 ${
            confirmClearAll
              ? 'bg-rose-600 text-white hover:bg-rose-700'
              : 'border border-rose-200 dark:border-rose-900/50 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30'
          }`}
        >
          <Trash2 className="w-4 h-4" />
          <span>
            {confirmClearAll
              ? 'Toque novamente para apagar todos'
              : 'Apagar todos os anúncios'}
          </span>
        </button>
      </div>
    </section>
  );
}
