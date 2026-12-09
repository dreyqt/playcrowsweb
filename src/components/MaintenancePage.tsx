import { useEffect } from 'react'
import CrowLogo from '../assets/playcrows-icon.jpg'
import { I18nProvider, useI18n, type LanguageCode } from '../i18n'
import { LanguageSelector } from './LanguageSelector'

const messages = {
  en: {
    title: 'Webshop under maintenance',
    status: 'The PlayCrows game servers have shut down. The webshop is closed to new purchases and payments.',
    support: 'For help with an existing payment, contact the PlayCrows team on Discord.',
    discord: 'Official Discord',
  },
  ko: {
    title: '웹샵 점검 중',
    status: 'PlayCrows 게임 서버가 종료되었습니다. 웹샵에서 신규 구매 및 결제를 할 수 없습니다.',
    support: '기존 결제에 관한 문의는 Discord에서 PlayCrows 팀에 연락해 주세요.',
    discord: '공식 Discord',
  },
  th: {
    title: 'เว็บช็อปอยู่ระหว่างการปรับปรุง',
    status: 'เซิร์ฟเวอร์เกม PlayCrows ปิดให้บริการแล้ว เว็บช็อปไม่รับการซื้อหรือชำระเงินใหม่',
    support: 'หากต้องการความช่วยเหลือเกี่ยวกับการชำระเงินที่ผ่านมา โปรดติดต่อทีม PlayCrows ทาง Discord',
    discord: 'Discord ทางการ',
  },
  pt: {
    title: 'Loja em manutenção',
    status: 'Os servidores do PlayCrows foram desligados. A loja não aceita novas compras nem pagamentos.',
    support: 'Para obter ajuda com um pagamento já realizado, contate a equipe do PlayCrows no Discord.',
    discord: 'Discord oficial',
  },
  'zh-TW': {
    title: '網路商店維護中',
    status: 'PlayCrows 遊戲伺服器已關閉。網路商店已停止接受新訂單及付款。',
    support: '如需查詢已完成的付款，請透過 Discord 聯絡 PlayCrows 團隊。',
    discord: '官方 Discord',
  },
  ru: {
    title: 'Магазин на обслуживании',
    status: 'Игровые серверы PlayCrows отключены. Магазин больше не принимает новые заказы и платежи.',
    support: 'Если вам нужна помощь с ранее совершённым платежом, обратитесь к команде PlayCrows в Discord.',
    discord: 'Официальный Discord',
  },
} satisfies Record<LanguageCode, { title: string; status: string; support: string; discord: string }>

function MaintenanceNotice() {
  const { language } = useI18n()
  const message = messages[language]

  useEffect(() => {
    document.title = `PlayCrows · ${message.title}`
  }, [message.title])

  return (
    <div className="flex min-h-dvh flex-col bg-[#0a0b0d] text-[#eee9df]">
      <header className="relative z-10 border-b">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-4 sm:px-6">
          <div className="flex items-center gap-3">
            <img src={CrowLogo} alt="" className="h-10 w-10 rounded-full object-cover" />
            <span className="text-sm font-bold tracking-wide">PlayCrows</span>
          </div>
          <LanguageSelector />
        </div>
      </header>

      <main className="grid flex-1 place-items-center bg-[radial-gradient(ellipse_at_top,rgba(211,173,98,0.12),transparent_60%)] px-4 py-12">
        <section aria-labelledby="maintenance-heading" className="w-full max-w-xl rounded-2xl border border-[#d3ad62]/25 bg-[#171a20] p-6 text-center shadow-2xl sm:p-12">
          <h1 id="maintenance-heading" className="text-3xl font-bold tracking-tight sm:text-4xl">{message.title}</h1>
          <p className="mt-4 text-base leading-relaxed text-[#d7d2c8]">{message.status}</p>
          <p className="mt-4 text-sm leading-relaxed text-[#b6b1a8]">{message.support}</p>
          <a
            href="https://discord.gg/Kmwfee38c"
            className="mt-7 inline-flex min-h-11 items-center justify-center rounded-lg bg-[#d3ad62] px-5 text-sm font-bold text-[#0a0b0d] transition hover:bg-[#e8c77f] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#d3ad62]"
          >
            {message.discord}
          </a>
        </section>
      </main>
    </div>
  )
}

export function MaintenancePage() {
  return <I18nProvider><MaintenanceNotice /></I18nProvider>
}
