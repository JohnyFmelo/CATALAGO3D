import { Package, Save, UserCheck } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import whatsappIcon from '../../whatsapp-svgrepo-com.svg';
import {
  CustomerOrder,
  ORDER_STATUS_OPTIONS,
  OrderStatus,
  UserProfile,
} from '../types/catalog';
import { formatBRL } from '../utils/pricing';
import { ProductVisual } from './ProductVisual';

const WHATSAPP_NUMBER = '5565981147661';

interface MyOrdersViewProps {
  isOwner: boolean;
  userProfile: UserProfile | null;
  orders: CustomerOrder[];
  onSaveProfile: (data: {
    displayName: string;
    phone: string;
    address: string;
  }) => Promise<void>;
  onUpdateOrderStatus?: (orderId: string, status: OrderStatus) => Promise<void>;
  onGoToCatalog: () => void;
}

export function MyOrdersView({
  isOwner,
  userProfile,
  orders,
  onSaveProfile,
  onUpdateOrderStatus,
  onGoToCatalog,
}: MyOrdersViewProps) {
  const [displayName, setDisplayName] = useState(userProfile?.displayName || '');
  const [phone, setPhone] = useState(userProfile?.phone || '');
  const [address, setAddress] = useState(userProfile?.address || '');
  const [profileStatus, setProfileStatus] = useState('');
  const [isSavingProfile, setIsSavingProfile] = useState(false);

  useEffect(() => {
    setDisplayName(userProfile?.displayName || '');
    setPhone(userProfile?.phone || '');
    setAddress(userProfile?.address || '');
  }, [userProfile]);

  const handleProfileSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSavingProfile(true);
    setProfileStatus('Salvando dados...');
    try {
      await onSaveProfile({
        displayName: displayName.trim(),
        phone: phone.trim(),
        address: address.trim(),
      });
      setProfileStatus('Dados salvos!');
    } catch (err) {
      setProfileStatus(
        err instanceof Error ? err.message : 'Erro ao salvar seus dados.',
      );
    } finally {
      setIsSavingProfile(false);
    }
  };

  const formatDate = (ms: number) => {
    if (!ms) return '';
    return new Date(ms).toLocaleDateString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const buildOrderWhatsappUrl = (order: CustomerOrder) => {
    const lines = [
      `Olá! Gostaria de acompanhar meu pedido na *Criar Studio 3D*:`,
      ``,
      `• *Produto:* ${order.productName}`,
      `• *Quantidade:* ${order.quantity}`,
      `• *Total:* ${formatBRL(order.totalPrice)}`,
    ];
    if ((order.affiliateCommission ?? 0) > 0) {
      lines.push(
        `• *Comissão afiliado:* ${formatBRL(order.affiliateCommission || 0)} (${Math.round(
          (order.affiliateCommissionRate ?? 0.5) * 100,
        )}%)`,
      );
    }
    if (order.colorPreference) {
      lines.push(`• *Cor / acabamento:* ${order.colorPreference}`);
    }
    if (order.customerName) {
      lines.push(`• *Cliente:* ${order.customerName}`);
    }
    if (order.customerPhone) {
      lines.push(`• *WhatsApp:* ${order.customerPhone}`);
    }
    if (order.customerAddress) {
      lines.push(`• *Endereço:* ${order.customerAddress}`);
    }
    return `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(lines.join('\n'))}`;
  };

  const inputClass =
    'w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-sm text-zinc-900 dark:text-zinc-50 placeholder-zinc-400 focus:outline-none focus:border-zinc-900 dark:focus:border-zinc-100';

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50">
            {isOwner ? 'Pedidos recebidos' : 'Meus pedidos'}
          </h2>
          <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-1">
            {isOwner
              ? 'Acompanhe os pedidos enviados pelos clientes pelo WhatsApp.'
              : 'Seu histórico de pedidos e dados para agilizar novas compras.'}
          </p>
        </div>

        <button
          type="button"
          onClick={onGoToCatalog}
          className="min-h-[44px] px-4 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-sm font-medium text-zinc-900 dark:text-zinc-50 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors self-start sm:self-auto"
        >
          Voltar ao catálogo
        </button>
      </div>

      <form
        onSubmit={handleProfileSubmit}
        className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-5 sm:p-6 space-y-4"
      >
        <div className="flex items-center gap-2 text-sm font-semibold text-zinc-900 dark:text-zinc-50">
          <UserCheck className="w-4 h-4 text-zinc-900 dark:text-zinc-100" />
          <span>Meus dados ({isOwner ? 'Administrador' : 'Cliente'})</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label
              htmlFor="client-name"
              className="block text-xs font-medium text-zinc-600 dark:text-zinc-400"
            >
              Nome completo
            </label>
            <input
              id="client-name"
              type="text"
              maxLength={120}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Seu nome"
              className={inputClass}
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="client-phone"
              className="block text-xs font-medium text-zinc-600 dark:text-zinc-400"
            >
              WhatsApp para contato
            </label>
            <input
              id="client-phone"
              type="tel"
              maxLength={30}
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="(65) 9..."
              className={inputClass}
            />
          </div>

          <div className="space-y-1.5 sm:col-span-2">
            <label
              htmlFor="client-address"
              className="block text-xs font-medium text-zinc-600 dark:text-zinc-400"
            >
              Endereço de entrega / Bairro (opcional)
            </label>
            <input
              id="client-address"
              type="text"
              maxLength={300}
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Rua, número, bairro — Cuiabá / MT"
              className={inputClass}
            />
          </div>
        </div>

        <div className="flex items-center justify-between gap-3 flex-wrap">
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            {profileStatus || 'Estes dados preenchem automaticamente seus próximos pedidos.'}
          </p>

          <button
            type="submit"
            disabled={isSavingProfile}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-xs sm:text-sm font-medium flex items-center gap-2 hover:opacity-90 disabled:opacity-60 transition-opacity"
          >
            <Save className="w-4 h-4" />
            <span>Salvar dados</span>
          </button>
        </div>
      </form>

      <div className="space-y-3">
        <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-50">
          Histórico de pedidos ({orders.length})
        </h3>

        {orders.length === 0 ? (
          <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-8 text-center space-y-3">
            <Package className="w-8 h-8 mx-auto text-zinc-400" />
            <p className="text-sm text-zinc-500 dark:text-zinc-400">
              Nenhum pedido registrado ainda. Escolha uma peça no catálogo para enviar seu pedido pelo WhatsApp.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {orders.map((order) => (
              <div
                key={order.id}
                className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="flex items-start gap-3.5 min-w-0">
                  <ProductVisual
                    photo={order.productPhoto}
                    emoji={order.productEmoji}
                    name={order.productName}
                    size="thumb"
                    className="w-16 h-14 rounded-xl shrink-0"
                  />

                  <div className="min-w-0 space-y-1">
                    <p className="text-sm sm:text-base font-semibold text-zinc-900 dark:text-zinc-50 truncate">
                      {order.productName}
                    </p>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 font-mono-num">
                      {order.quantity}× {formatBRL(order.unitPrice)} · Total{' '}
                      <strong className="text-zinc-900 dark:text-zinc-50">
                        {formatBRL(order.totalPrice)}
                      </strong>{' '}
                      · {order.material}
                    </p>
                    {(order.affiliateCommission ?? 0) > 0 && (
                      <p className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 font-mono-num">
                        Comissão afiliado: {formatBRL(order.affiliateCommission || 0)} ·{' '}
                        {Math.round((order.affiliateCommissionRate ?? 0.5) * 100)}%
                      </p>
                    )}
                    {(order.colorPreference || order.notes) && (
                      <p className="text-xs text-zinc-500 dark:text-zinc-400">
                        {[
                          order.colorPreference && `Cor: ${order.colorPreference}`,
                          order.notes && `Obs: ${order.notes}`,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </p>
                    )}
                    {isOwner && (
                      <p className="text-xs text-zinc-500 dark:text-zinc-400">
                        Cliente: {order.customerName || order.customerEmail}
                        {order.customerPhone ? ` · ${order.customerPhone}` : ''}
                      </p>
                    )}
                    <p className="text-[11px] text-zinc-400 dark:text-zinc-500 font-mono-num">
                      {formatDate(order.createdAtMs)} · Status: {order.status}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0 flex-wrap">
                  {isOwner && onUpdateOrderStatus && (
                    <select
                      aria-label="Status do pedido"
                      value={order.status}
                      onChange={(e) =>
                        void onUpdateOrderStatus(
                          order.id,
                          e.target.value as OrderStatus,
                        )
                      }
                      className="min-h-[40px] px-3 py-1.5 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-xs font-medium text-zinc-900 dark:text-zinc-50"
                    >
                      {ORDER_STATUS_OPTIONS.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                  )}

                  <a
                    href={buildOrderWhatsappUrl(order)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[40px] px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap"
                  >
                    <img
                      src={whatsappIcon}
                      alt=""
                      aria-hidden="true"
                      className="w-3.5 h-3.5 shrink-0 brightness-0 invert"
                    />
                    <span>WhatsApp</span>
                  </a>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
