import { pick, TRICK_PAUSE_PRESETS_MS, type Settings } from './settings';
import { useState } from 'react';
import { BackButton } from './components/buttons';
import { defaultServerUrl } from './native';
import { SERVER_URL } from './net/socket';
import {
  normalizeServerUrl,
  probeServer,
  resetServer,
  serverSwitchAvailable,
  serverSwitchUnlocked,
  switchServer,
  unlockServerSwitch,
} from './serverSwitch';

function Toggle({ label, hint, value, onChange }: { label: string; hint?: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <button
      className="w-full flex items-center justify-between gap-4 py-2.5 border-b border-emerald-800 text-left"
      onClick={() => onChange(!value)}
    >
      <span>
        <span className="block text-sm text-white">{label}</span>
        {hint && <span className="block text-xs text-emerald-300 mt-0.5">{hint}</span>}
      </span>
      <span
        className={`w-11 h-6 p-0.5 rounded-full flex-shrink-0 flex items-center transition-colors ${value ? 'justify-end bg-amber-400' : 'justify-start bg-emerald-800'}`}
      >
        <span className="w-5 h-5 rounded-full bg-white" />
      </span>
    </button>
  );
}

/**
 * Native-only "which backend" row. Locked until the switch token is entered
 * (serverSwitch.ts); resetting to the built-in server is always allowed.
 * Not rendered at all on web, or in a native build made without a token.
 */
function ServerSection({ t }: { t: (en: string, ar: string) => string }) {
  const [stage, setStage] = useState<'idle' | 'token' | 'url'>(serverSwitchUnlocked() ? 'url' : 'idle');
  const [token, setToken] = useState('');
  const [url, setUrl] = useState(SERVER_URL);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const builtIn = defaultServerUrl();
  const custom = builtIn !== null && SERVER_URL !== builtIn;

  const submitToken = async () => {
    setBusy(true);
    setError(null);
    const ok = await unlockServerSwitch(token);
    setBusy(false);
    setToken('');
    if (ok) setStage('url');
    else setError(t('Wrong token.', 'رمز خاطئ.'));
  };

  const submitUrl = async () => {
    const normalized = normalizeServerUrl(url);
    if (!normalized) {
      setError(t('Enter a full https:// address.', 'أدخل عنواناً كاملاً يبدأ بـ https://'));
      return;
    }
    setBusy(true);
    setError(null);
    const reachable = await probeServer(normalized);
    setBusy(false);
    if (!reachable) {
      setError(t('No Leekha server answered at that address.', 'لا يوجد خادم ليخة يستجيب على هذا العنوان.'));
      return;
    }
    switchServer(normalized);
  };

  const input = 'w-full bg-emerald-900 border border-emerald-700 rounded-lg px-3 py-2 text-sm text-white';
  const primary = 'px-3.5 py-1.5 rounded-full text-sm font-medium bg-amber-400 text-emerald-950 disabled:opacity-50';
  const secondary = 'px-3.5 py-1.5 rounded-full text-sm font-medium bg-emerald-800 text-emerald-100';

  return (
    <div className="py-2.5 border-b border-emerald-800">
      <span className="block text-sm text-white">{t('Server', 'الخادم')}</span>
      <span className={`block text-xs mt-0.5 break-all ${custom ? 'text-amber-300' : 'text-emerald-300'}`}>
        {SERVER_URL}
        {custom && ` (${t('custom', 'مخصص')})`}
      </span>

      {stage === 'idle' && (
        <div className="flex flex-wrap gap-2 mt-2">
          <button className={secondary} onClick={() => setStage('token')}>
            {t('Change server', 'تغيير الخادم')}
          </button>
          {custom && (
            <button className={secondary} onClick={resetServer}>
              {t('Back to default', 'العودة للافتراضي')}
            </button>
          )}
        </div>
      )}

      {stage === 'token' && (
        <form
          className="mt-2 space-y-2"
          onSubmit={(e) => {
            e.preventDefault();
            void submitToken();
          }}
        >
          <input
            className={input}
            type="password"
            autoComplete="off"
            autoCapitalize="off"
            placeholder={t('Secret token', 'الرمز السري')}
            value={token}
            onChange={(e) => setToken(e.target.value)}
          />
          <div className="flex gap-2">
            <button type="submit" className={primary} disabled={busy || !token}>
              {t('Unlock', 'فتح')}
            </button>
            <button type="button" className={secondary} onClick={() => { setStage('idle'); setError(null); }}>
              {t('Cancel', 'إلغاء')}
            </button>
          </div>
        </form>
      )}

      {stage === 'url' && (
        <form
          className="mt-2 space-y-2"
          onSubmit={(e) => {
            e.preventDefault();
            void submitUrl();
          }}
        >
          <input
            className={input}
            type="url"
            inputMode="url"
            autoComplete="off"
            autoCapitalize="off"
            dir="ltr"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
          />
          <span className="block text-xs text-emerald-300">
            {t(
              'Switching signs you out and leaves any room you are in.',
              'التبديل يسجل خروجك ويغادر أي غرفة أنت فيها.',
            )}
          </span>
          <div className="flex flex-wrap gap-2">
            <button type="submit" className={primary} disabled={busy}>
              {busy ? t('Checking…', 'جارٍ التحقق…') : t('Connect', 'اتصال')}
            </button>
            {custom && (
              <button type="button" className={secondary} onClick={resetServer}>
                {t('Back to default', 'العودة للافتراضي')}
              </button>
            )}
            <button type="button" className={secondary} onClick={() => { setStage('idle'); setError(null); }}>
              {t('Cancel', 'إلغاء')}
            </button>
          </div>
        </form>
      )}

      {error && <span className="block text-xs text-rose-300 mt-2">{error}</span>}
    </div>
  );
}

export function SettingsScreen({
  settings,
  onUpdate,
  onBack,
}: {
  settings: Settings;
  onUpdate: (patch: Partial<Settings>) => void;
  onBack: () => void;
}) {
  const t = (en: string, ar: string) => pick(settings.language, en, ar);
  return (
    <div className="min-h-full bg-felt-950 text-white px-6 py-6">
      <BackButton label={t('Back', 'رجوع')} onClick={onBack} />
      <h2 className="text-2xl font-bold mt-4 mb-3">{t('Settings', 'الإعدادات')}</h2>

      <div className="max-w-md">
        <div className="flex items-center justify-between py-2.5 border-b border-emerald-800">
          <span className="text-sm">{t('Language', 'اللغة')}</span>
          <div className="flex gap-2">
            <button
              className={`px-3 py-1 rounded-full text-sm ${settings.language === 'en' ? 'bg-amber-400 text-emerald-950' : 'bg-emerald-800'}`}
              onClick={() => onUpdate({ language: 'en' })}
            >
              English
            </button>
            <button
              className={`px-3 py-1 rounded-full text-sm ${settings.language === 'ar' ? 'bg-amber-400 text-emerald-950' : 'bg-emerald-800'}`}
              onClick={() => onUpdate({ language: 'ar' })}
            >
              العربية
            </button>
          </div>
        </div>

        <Toggle
          label={t('Confirm before playing a card', 'تأكيد قبل لعب الورقة')}
          hint={t(
            'Tap to raise a card, tap again to confirm. Turn off for single-tap play.',
            'اضغط لرفع الورقة، واضغط مرة أخرى للتأكيد. أوقف هذا الخيار للعب بضغطة واحدة.',
          )}
          value={settings.confirmBeforePlay}
          onChange={(v) => onUpdate({ confirmBeforePlay: v })}
        />
        <Toggle
          label={t('Auto play when only one legal card', 'اللعب التلقائي عند وجود ورقة قانونية واحدة')}
          hint={t('Skips the confirm step when you have no real choice.', 'يتخطى خطوة التأكيد عندما لا يوجد خيار حقيقي.')}
          value={settings.autoPlaySingleLegal}
          onChange={(v) => onUpdate({ autoPlaySingleLegal: v })}
        />
        <Toggle
          label={t('Four color deck', 'أوراق بأربعة ألوان')}
          value={settings.fourColorDeck}
          onChange={(v) => onUpdate({ fourColorDeck: v })}
        />
        <Toggle label={t('Sound', 'الصوت')} value={settings.sound} onChange={(v) => onUpdate({ sound: v })} />
        <Toggle label={t('Haptics', 'الاهتزاز')} value={settings.haptics} onChange={(v) => onUpdate({ haptics: v })} />
        <Toggle
          label={t('Reduced motion', 'تقليل الحركة')}
          value={settings.reducedMotion}
          onChange={(v) => onUpdate({ reducedMotion: v })}
        />
        <Toggle
          label={t('Auto-join voice', 'الانضمام التلقائي للصوت')}
          hint={t('Open the mic automatically when you enter an online room.', 'افتح الميكروفون تلقائياً عند دخول غرفة عبر الإنترنت.')}
          value={settings.voiceAutoJoin}
          onChange={(v) => onUpdate({ voiceAutoJoin: v })}
        />

        <div className="py-2.5 border-b border-emerald-800">
          <span className="block text-sm text-white">{t('Bot difficulty', 'مستوى الروبوتات')}</span>
          <span className="block text-xs text-emerald-300 mt-0.5 mb-2">
            {t(
              'For local games against bots. Oracle sees every hand (it cheats).',
              'للألعاب المحلية ضد الروبوتات. العرّاف يرى كل الأوراق (يغش).',
            )}
          </span>
          <div className="flex flex-wrap gap-2">
            {(
              [
                ['easy', 'Easy', 'سهل'],
                ['medium', 'Medium', 'متوسط'],
                ['hard', 'Hard', 'صعب'],
                ['insane', 'Oracle', 'العرّاف'],
              ] as const
            ).map(([level, en, ar]) => (
              <button
                key={level}
                className={`px-3.5 py-1.5 rounded-full text-sm font-medium ${settings.botDifficulty === level ? 'bg-amber-400 text-emerald-950' : 'bg-emerald-800 text-emerald-100'}`}
                onClick={() => onUpdate({ botDifficulty: level })}
              >
                {t(en, ar)}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-between py-2.5 border-b border-emerald-800">
          <span>
            <span className="block text-sm text-white">{t('Trick pause', 'مدة توقف اللفة')}</span>
            <span className="block text-xs text-emerald-300 mt-0.5">
              {t('How long the finished trick stays on screen before clearing.', 'مدة بقاء اللفة المكتملة على الشاشة قبل مسحها.')}
            </span>
          </span>
          <select
            className="bg-emerald-800 text-white text-sm rounded-lg px-2 py-1.5"
            value={settings.trickPauseMs}
            onChange={(e) => onUpdate({ trickPauseMs: Number(e.target.value) })}
          >
            {TRICK_PAUSE_PRESETS_MS.map((ms) => (
              <option key={ms} value={ms}>
                {t(`${ms / 1000}s`, `${ms / 1000} ث`)}
              </option>
            ))}
          </select>
        </div>

        {serverSwitchAvailable() && <ServerSection t={t} />}
      </div>
    </div>
  );
}
