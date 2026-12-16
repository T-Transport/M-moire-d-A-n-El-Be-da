import { useEffect, useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  HeartHandshake,
  Lock,
  MessageSquareWarning,
  Send,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import type { AdminMessageMotif, ConfirmationNotice, Tombe } from '../types.ts';
import { useI18n } from '../lib/i18n.tsx';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface AboutContactViewProps {
  prefillTombe?: Tombe | null;
  onClearPrefill?: () => void;
  onNotify?: (notice: Omit<ConfirmationNotice, 'id'>) => void;
}

export function AboutContactView({
  prefillTombe,
  onClearPrefill,
  onNotify,
}: AboutContactViewProps) {
  const { lang, formatZone } = useI18n();
  const isAr = lang === 'ar';

  const [motif, setMotif] = useState<AdminMessageMotif>(
    prefillTombe ? 'erreur_anomalie' : 'erreur_anomalie',
  );
  const [nomDemandeur, setNomDemandeur] = useState('');
  const [contact, setContact] = useState('');
  const [tombeLabel, setTombeLabel] = useState('');
  const [tombeId, setTombeId] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submittedSuccess, setSubmittedSuccess] = useState(false);

  useEffect(() => {
    if (prefillTombe) {
      setTombeId(UUID_REGEX.test(prefillTombe.id) ? prefillTombe.id : null);
      setTombeLabel(
        prefillTombe.statut === 'non_identifiee'
          ? `${formatZone(prefillTombe.carre)} · ${formatZone(prefillTombe.regionCarre)}`
          : `${prefillTombe.nom} ${prefillTombe.prenom} · ${formatZone(prefillTombe.carre)}`,
      );
      setError(null);
      setSubmittedSuccess(false);
    }
  }, [prefillTombe, formatZone]);

  const handleDetachTombe = () => {
    setTombeId(null);
    setTombeLabel('');
    onClearPrefill?.();
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (nomDemandeur.trim().length < 2) {
      setError(
        isAr
          ? 'يرجى إدخال اسمك أو صفتك (حرفين على الأقل).'
          : 'Veuillez indiquer votre nom ou votre qualité (2 caractères minimum).',
      );
      return;
    }

    if (message.trim().length < 10) {
      setError(
        isAr
          ? 'يرجى توضيح طلبك في رسالة لا تقل عن 10 أحرف.'
          : 'Veuillez détailler votre demande en au moins 10 caractères.',
      );
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/messages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          motif,
          nomDemandeur: nomDemandeur.trim(),
          contact: contact.trim() || null,
          tombeId: tombeId && UUID_REGEX.test(tombeId) ? tombeId : null,
          tombeLabel: tombeLabel.trim() || null,
          message: message.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(
          data.error ||
            (isAr ? 'تعذر إرسال رسالتك حاليًا.' : 'Impossible d’envoyer votre message.'),
        );
      }

      setSubmittedSuccess(true);
      setNomDemandeur('');
      setContact('');
      setMessage('');
      setTombeId(null);
      setTombeLabel('');
      onClearPrefill?.();

      onNotify?.({
        kind: 'success',
        title: isAr ? 'تم إرسال رسالتك إلى المشرف' : 'Message transmis à l’administrateur',
        message: isAr
          ? 'تم تسجيل طلبك بسرية تامة وستتم معالجته في أقرب وقت ممكن.'
          : 'Votre signalement ou demande a bien été transmis en toute confidentialité et sera traité dans les plus brefs délais.',
      });
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : isAr
            ? 'حدث خطأ أثناء الإرسال.'
            : 'Une erreur est survenue lors de l’envoi.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const motifOptions: Array<{ value: AdminMessageMotif; labelFr: string; labelAr: string }> = [
    {
      value: 'erreur_anomalie',
      labelFr: 'Signaler une erreur ou anomalie (nom, dates, position GPS…)',
      labelAr: 'التبليغ عن خطأ أو خلل (الاسم، التواريخ، موقع GPS…)',
    },
    {
      value: 'rectification',
      labelFr: 'Demande de rectification (membre de la famille)',
      labelAr: 'طلب تصحيح بيانات (أحد أفراد العائلة)',
    },
    {
      value: 'suppression',
      labelFr: 'Demande de suppression de fiche ou localisation (Loi n° 18-07)',
      labelAr: 'طلب حذف بطاقة أو موقع من الخريطة (القانون رقم 18-07)',
    },
    {
      value: 'autre',
      labelFr: 'Autre remarque ou suggestion',
      labelAr: 'ملاحظة أو استفسار آخر',
    },
  ];

  return (
    <main className="max-w-[1360px] mx-auto w-full px-4 sm:px-6 py-6 sm:py-8 pb-24 md:pb-12">
      <div className="mb-6 max-w-3xl">
        <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#18181B]">
          {isAr
            ? 'حول التطبيق والتواصل مع المشرف'
            : 'À propos de l’application & Contact administrateur'}
        </h1>
        <p className="text-sm text-[#52525B] mt-1.5 leading-relaxed">
          {isAr
            ? 'ميثاق احترام الموتى والخصوصية (القانون الجزائري رقم 18-07) واستمارة التبليغ عن الأخطاء أو طلب الحذف.'
            : 'Charte de respect des défunts, conformité à la loi algérienne n° 18-07 et formulaire direct pour contacter l’administrateur.'}
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Civic Notice & Legal Privacy Charter */}
        <section className="lg:col-span-6 bg-white border border-[#E4E2DC] rounded-2xl p-5 sm:p-7 space-y-6">
          {/* Block 1: À propos de l'application */}
          <div className="space-y-2.5">
            <div className="flex items-center gap-2.5 text-[#14532D]">
              <HeartHandshake className="w-5 h-5 shrink-0" aria-hidden="true" />
              <h2 className="font-display text-xl font-semibold text-[#18181B]">
                {isAr ? 'حول التطبيق' : 'À propos de l’application'}
              </h2>
            </div>
            <p className="text-sm text-[#27272A] leading-relaxed">
              {isAr
                ? 'هذا التطبيق هو مبادرة مواطنة مجانية صُممت لمساعدة العائلات والزوار على تحديد مواقع القبور داخل مقبرة عين البيضاء (وهران).'
                : 'Cette application est une initiative citoyenne gratuite conçue pour aider les familles et les visiteurs à localiser les sépultures au sein du cimetière d’Aïn El Beïda (Oran).'}
            </p>
          </div>

          <hr className="border-[#EFECE6]" />

          {/* Block 2: Respect des défunts et de la vie privée */}
          <div className="space-y-3">
            <div className="flex items-center gap-2.5 text-[#14532D]">
              <ShieldCheck className="w-5 h-5 shrink-0" aria-hidden="true" />
              <h2 className="font-display text-lg font-semibold text-[#18181B]">
                {isAr ? 'احترام الموتى وحماية الحياة الخاصة' : 'Respect des défunts et de la vie privée'}
              </h2>
            </div>

            <ul className="space-y-3 text-sm text-[#27272A] leading-relaxed">
              <li className="flex items-start gap-2.5">
                <span
                  className="w-1.5 h-1.5 rounded-full bg-[#14532D] mt-2 shrink-0"
                  aria-hidden="true"
                />
                <span>
                  {isAr
                    ? 'المعلومات المعروضة (اللقب، الاسم، التواريخ وموقع GPS) تخص المتوفين فقط وتهدف إلى تسهيل توجيه الأقارب والزوار.'
                    : 'Les informations affichées (nom, prénom, dates et emplacement GPS) concernent uniquement les personnes défuntes et visent à faciliter l’orientation des proches.'}
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <span
                  className="w-1.5 h-1.5 rounded-full bg-[#14532D] mt-2 shrink-0"
                  aria-hidden="true"
                />
                <span>
                  {isAr
                    ? 'وفقًا للقانون الجزائري رقم 18-07 المتعلق بحماية الأشخاص الطبيعيين في مجال معالجة المعطيات ذات الطابع الشخصي، لا يتم نشر أو استغلال أي معطيات شخصية تخص الأحياء (أرقام الهاتف، العناوين الخاصة) لأغراض تجارية.'
                    : 'Conformément à la loi algérienne n° 18-07 relative à la protection des données à caractère personnel, aucune donnée personnelle appartenant à des personnes vivantes (numéros de téléphone, adresses privées) n’est publiée ou exploitée à des fins commerciales.'}
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <span
                  className="w-1.5 h-1.5 rounded-full bg-[#14532D] mt-2 shrink-0"
                  aria-hidden="true"
                />
                <span>
                  {isAr
                    ? 'يلتزم المستخدمون بإضافة معلومات دقيقة ومحترمة فقط. ولا يتم جمع أو نشر أي صور في التطبيق حفاظًا على حرمة المكان وخصوصية الزوار.'
                    : 'Les utilisateurs s’engagent à n’ajouter que des informations exactes et respectueuses. Aucune photo n’est collectée ni publiée dans l’application afin de préserver la dignité des lieux et la vie privée des visiteurs.'}
                </span>
              </li>
            </ul>
          </div>

          <hr className="border-[#EFECE6]" />

          {/* Block 3: Droit de rectification et de suppression */}
          <div className="space-y-2.5">
            <div className="flex items-center gap-2.5 text-[#14532D]">
              <Trash2 className="w-5 h-5 shrink-0" aria-hidden="true" />
              <h2 className="font-display text-lg font-semibold text-[#18181B]">
                {isAr ? 'حق التصحيح والحذف' : 'Droit de rectification et de suppression'}
              </h2>
            </div>
            <p className="text-sm text-[#27272A] leading-relaxed">
              {isAr
                ? 'إذا كنت أحد أفراد عائلة متوفى وترغب في تعديل أو حذف بطاقة أو موقع من الخريطة، يرجى التواصل معنا عبر الاستمارة المقابلة. سيتم الحذف في أقرب الآجال.'
                : 'Si vous êtes membre de la famille d’un défunt et souhaitez modifier ou retirer une fiche ou une localisation de la carte, veuillez nous contacter. La suppression sera effectuée dans les plus brefs délais.'}
            </p>
          </div>
        </section>

        {/* Right Column: Private Message Form to Administrator */}
        <section className="lg:col-span-6 bg-white border border-[#E4E2DC] rounded-2xl p-5 sm:p-7 space-y-5">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2.5 text-[#14532D]">
              <MessageSquareWarning className="w-5 h-5 shrink-0" aria-hidden="true" />
              <h2 className="font-display text-xl font-semibold text-[#18181B]">
                {isAr ? 'إرسال رسالة إلى المشرف' : 'Laisser un message à l’administrateur'}
              </h2>
            </div>
            <p className="text-xs text-[#52525B] leading-relaxed">
              {isAr
                ? 'للتبليغ عن خطأ أو خلل، أو لتقديم طلب تصحيح أو حذف بيانات. رسالتك خاصة ولا تظهر إلا للمشرف.'
                : 'Signalez une erreur, une anomalie ou formulez une demande de rectification ou de suppression de données. Votre message reste strictement confidentiel.'}
            </p>
          </div>

          {submittedSuccess ? (
            <div className="p-5 bg-[#14532D]/[0.06] border border-[#14532D]/25 rounded-2xl space-y-3">
              <div className="flex items-center gap-2 text-[#14532D]">
                <CheckCircle2 className="w-5 h-5 shrink-0" aria-hidden="true" />
                <p className="text-sm font-semibold text-[#18181B]">
                  {isAr
                    ? 'تم استلام رسالتك بنجاح'
                    : 'Votre message a bien été transmis à l’administrateur'}
                </p>
              </div>
              <p className="text-xs text-[#3F3F46] leading-relaxed">
                {isAr
                  ? 'سيقوم المشرف بمراجعة طلبك وتنفيذ التصحيح أو الحذف في أقرب الآجال.'
                  : 'L’administrateur consultera votre demande et effectuera la correction ou la suppression dans les plus brefs délais.'}
              </p>
              <button
                type="button"
                onClick={() => setSubmittedSuccess(false)}
                className="min-h-[42px] px-4 py-2 bg-white hover:bg-[#F4F3EE] border border-[#D4D0C5] text-[#18181B] text-xs font-semibold rounded-xl cursor-pointer"
              >
                {isAr ? 'إرسال رسالة أخرى' : 'Envoyer un autre message'}
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {tombeId && tombeLabel && (
                <div className="p-3 bg-[#F7F6F2] border border-[#D4D0C5] rounded-xl flex items-center justify-between gap-2 text-xs">
                  <span className="text-[#18181B]">
                    {isAr ? 'البطاقة المعنية:' : 'Fiche concernée :'}{' '}
                    <strong>{tombeLabel}</strong>
                  </span>
                  <button
                    type="button"
                    onClick={handleDetachTombe}
                    className="p-1 text-[#52525B] hover:text-[#18181B] rounded cursor-pointer"
                    aria-label={isAr ? 'إزالة الربط' : 'Détacher la fiche'}
                  >
                    <X className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              )}

              <div>
                <label
                  htmlFor="msg-motif"
                  className="block text-xs font-semibold text-[#27272A] mb-1.5"
                >
                  {isAr ? 'موضوع الطلب *' : 'Objet de votre demande *'}
                </label>
                <select
                  id="msg-motif"
                  value={motif}
                  onChange={(e) => setMotif(e.target.value as AdminMessageMotif)}
                  className="w-full min-h-[44px] px-3 py-2 bg-[#F7F6F2] border border-[#D4D0C5] rounded-xl text-sm text-[#18181B] focus:outline-none focus:bg-white focus:border-[#14532D]"
                >
                  {motifOptions.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {isAr ? opt.labelAr : opt.labelFr}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label
                    htmlFor="msg-name"
                    className="block text-xs font-semibold text-[#27272A] mb-1.5"
                  >
                    {isAr ? 'الاسم أو الصفة (أحد أفراد العائلة، زائر) *' : 'Votre nom ou qualité *'}
                  </label>
                  <input
                    id="msg-name"
                    type="text"
                    required
                    maxLength={100}
                    value={nomDemandeur}
                    onChange={(e) => setNomDemandeur(e.target.value)}
                    placeholder={isAr ? 'مثال: كريم (ابن المتوفى)' : 'Ex. Karim (membre de la famille)'}
                    className="w-full min-h-[44px] px-3.5 py-2 bg-[#F7F6F2] border border-[#D4D0C5] rounded-xl text-sm text-[#18181B] focus:outline-none focus:bg-white focus:border-[#14532D]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="msg-contact"
                    className="block text-xs font-semibold text-[#27272A] mb-1.5"
                  >
                    {isAr ? 'البريد الإلكتروني (اختياري وسري)' : 'E-mail de suivi (facultatif)'}
                  </label>
                  <input
                    id="msg-contact"
                    type="text"
                    maxLength={120}
                    value={contact}
                    onChange={(e) => setContact(e.target.value)}
                    placeholder={isAr ? 'للرد عليك فقط (لن يُنشر أبدًا)' : 'Pour vous répondre uniquement'}
                    className="w-full min-h-[44px] px-3.5 py-2 bg-[#F7F6F2] border border-[#D4D0C5] rounded-xl text-sm text-[#18181B] focus:outline-none focus:bg-white focus:border-[#14532D]"
                  />
                </div>
              </div>

              {!tombeId && (
                <div>
                  <label
                    htmlFor="msg-tombe-ref"
                    className="block text-xs font-semibold text-[#27272A] mb-1.5"
                  >
                    {isAr
                      ? 'اسم المتوفى أو المربع المعني (اختياري)'
                      : 'Nom du défunt ou carré concerné (facultatif)'}
                  </label>
                  <input
                    id="msg-tombe-ref"
                    type="text"
                    maxLength={160}
                    value={tombeLabel}
                    onChange={(e) => setTombeLabel(e.target.value)}
                    placeholder={isAr ? 'مثال: بن علي محمد · المربع 05' : 'Ex. BENALI Mohamed · Carré 05'}
                    className="w-full min-h-[44px] px-3.5 py-2 bg-[#F7F6F2] border border-[#D4D0C5] rounded-xl text-sm text-[#18181B] focus:outline-none focus:bg-white focus:border-[#14532D]"
                  />
                </div>
              )}

              <div>
                <label
                  htmlFor="msg-body"
                  className="block text-xs font-semibold text-[#27272A] mb-1.5"
                >
                  {isAr ? 'تفاصيل الرسالة *' : 'Votre message *'}
                </label>
                <textarea
                  id="msg-body"
                  required
                  rows={5}
                  maxLength={1500}
                  value={message}
                  onChange={(e) => {
                    setMessage(e.target.value);
                    if (error) setError(null);
                  }}
                  placeholder={
                    isAr
                      ? 'صف الخطأ أو الخلل الملاحظ، أو حدّد طلب التصحيح أو الحذف المطلوب…'
                      : 'Décrivez l’erreur, l’anomalie constatée, ou précisez la rectification ou suppression souhaitée…'
                  }
                  className="w-full px-3.5 py-2.5 bg-[#F7F6F2] border border-[#D4D0C5] rounded-xl text-sm text-[#18181B] focus:outline-none focus:bg-white focus:border-[#14532D] resize-y"
                />
                <p className="mt-1 text-[11px] text-[#71717A] text-end tabular-nums">
                  {message.trim().length} / 1500 {isAr ? '(الحد الأدنى 10 أحرف)' : '(min. 10 caractères)'}
                </p>
              </div>

              <div className="flex items-start gap-2 text-[11px] text-[#52525B] bg-[#F7F6F2] border border-[#E4E2DC] rounded-xl px-3 py-2.5">
                <Lock className="w-3.5 h-3.5 text-[#14532D] shrink-0 mt-0.5" aria-hidden="true" />
                <span>
                  {isAr
                    ? 'بيانات التواصل التي تتركها هنا تُستخدم فقط لمعالجة طلبك ولا تُنشر للعموم أبدًا، وتُحذف بعد المعالجة وفق القانون رقم 18-07.'
                    : 'Vos coordonnées ne sont jamais rendues publiques : elles servent uniquement au traitement de votre demande par l’administrateur et sont supprimables après traitement (Loi n° 18-07).'}
                </span>
              </div>

              {error && (
                <div className="p-3 rounded-xl bg-[#FEF2F2] border border-[#DC2626]/30 text-xs text-[#991B1B]">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full min-h-[48px] px-5 py-2.5 bg-[#14532D] hover:bg-[#166534] text-white text-sm font-semibold rounded-xl inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-60 cursor-pointer"
              >
                <Send className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>
                  {submitting
                    ? isAr
                      ? 'جارٍ الإرسال…'
                      : 'Envoi en cours…'
                    : isAr
                      ? 'إرسال الرسالة إلى المشرف'
                      : 'Envoyer le message à l’administrateur'}
                </span>
              </button>
            </form>
          )}
        </section>
      </div>
    </main>
  );
}
