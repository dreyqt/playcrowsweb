import type { LanguageCode } from '../i18n'

export const V3_BETA = {
  path: '/v3-beta',
  pc: 'https://download.playcrows.com/p/261208-PlayCrows_v3.zip',
  android: 'https://download.playcrows.com/p/261208-PlayCrows_v3.apk',
  registration: 'https://accountdev.playcrows.com/register.php',
  releaseDate: '2026-12-08',
} as const

export const V3_BETA_NAV_LABELS: Record<LanguageCode, string> = {
  en: 'V3 Gunner Beta', ko: 'V3 Gunner 베타', th: 'V3 Gunner Beta',
  pt: 'Beta V3 Gunner', 'zh-TW': 'V3 Gunner 測試', ru: 'Бета V3 Gunner',
}

type BetaCopy = { title: string; duration: string; intro: string; pc: string; android: string; register: string; build: string; copy: string; copyFailed: string; loading: string; retry: string; back: string; announcement: string }

export const V3_BETA_COPY: Record<LanguageCode, BetaCopy> = {
  en: { title: 'PlayCrows V3 · New Gunner Class', duration: '7-day test', intro: 'Join the V3 test, try the new Gunner class, and take part in the beta promotion events below.', pc: 'Download for PC', android: 'Download for Android', register: 'Register a V3 account', build: 'Client release', copy: 'Copy V3 announcement', copyFailed: 'Could not copy automatically. Select and copy the announcement text below.', loading: 'Loading beta claims…', retry: 'Try again', back: 'V1 Web Shop', announcement: 'PLAYCROWS V3 BETA TEST\n\nDiscover the new Gunner class during our 7-day test. Join V3, explore the new class, and help us test the server.' },
  ko: { title: 'PlayCrows V3 · 신규 Gunner 클래스', duration: '7일 테스트', intro: 'V3 테스트에서 신규 Gunner 클래스를 체험하고 아래 베타 홍보 이벤트에 참여해 주세요.', pc: 'PC 다운로드', android: 'Android 다운로드', register: 'V3 계정 등록', build: '클라이언트 배포일', copy: 'V3 홍보 문구 복사', copyFailed: '자동 복사에 실패했습니다. 아래 홍보 문구를 선택하여 복사해 주세요.', loading: '베타 신청 불러오는 중…', retry: '다시 시도', back: 'V1 웹 상점', announcement: 'PLAYCROWS V3 베타 테스트\n\n7일간 진행되는 테스트에서 신규 Gunner 클래스를 만나보세요. V3에 참여해 새로운 클래스를 체험하고 서버 테스트를 도와주세요.' },
  th: { title: 'PlayCrows V3 · คลาสใหม่ Gunner', duration: 'ทดสอบ 7 วัน', intro: 'เข้าร่วมทดสอบ V3 ลองคลาสใหม่ Gunner และร่วมกิจกรรมโปรโมตเบต้าด้านล่าง', pc: 'ดาวน์โหลดสำหรับ PC', android: 'ดาวน์โหลดสำหรับ Android', register: 'สมัครบัญชี V3', build: 'วันที่เผยแพร่ไคลเอนต์', copy: 'คัดลอกประกาศ V3', copyFailed: 'คัดลอกอัตโนมัติไม่สำเร็จ โปรดเลือกและคัดลอกข้อความประกาศด้านล่าง', loading: 'กำลังโหลดคำขอเบต้า…', retry: 'ลองอีกครั้ง', back: 'ร้านค้า V1', announcement: 'PLAYCROWS V3 เปิดทดสอบเบต้า\n\nพบกับคลาสใหม่ Gunner ในช่วงทดสอบ 7 วัน เข้าร่วม V3 สำรวจคลาสใหม่ และช่วยเราทดสอบเซิร์ฟเวอร์' },
  pt: { title: 'PlayCrows V3 · Nova classe Gunner', duration: 'Teste de 7 dias', intro: 'Participe do teste V3, experimente a nova classe Gunner e participe dos eventos de divulgação abaixo.', pc: 'Baixar para PC', android: 'Baixar para Android', register: 'Criar uma conta V3', build: 'Versão do cliente', copy: 'Copiar anúncio V3', copyFailed: 'Não foi possível copiar automaticamente. Selecione e copie o anúncio abaixo.', loading: 'Carregando solicitações beta…', retry: 'Tentar novamente', back: 'Loja V1', announcement: 'TESTE BETA PLAYCROWS V3\n\nConheça a nova classe Gunner durante nosso teste de 7 dias. Entre no V3, explore a nova classe e ajude a testar o servidor.' },
  'zh-TW': { title: 'PlayCrows V3 · 全新 Gunner 職業', duration: '7 天測試', intro: '加入 V3 測試，體驗全新 Gunner 職業，並參與下方的測試宣傳活動。', pc: '下載 PC 版', android: '下載 Android 版', register: '註冊 V3 帳號', build: '客戶端發布日期', copy: '複製 V3 公告', copyFailed: '無法自動複製。請選取並複製下方公告文字。', loading: '正在載入測試申請…', retry: '重試', back: 'V1 商城', announcement: 'PLAYCROWS V3 BETA 測試\n\n在為期 7 天的測試中體驗全新 Gunner 職業。加入 V3、探索新職業，並協助我們測試伺服器。' },
  ru: { title: 'PlayCrows V3 · Новый класс Gunner', duration: 'Тест на 7 дней', intro: 'Присоединяйтесь к тесту V3, попробуйте новый класс Gunner и участвуйте в событиях продвижения ниже.', pc: 'Скачать для ПК', android: 'Скачать для Android', register: 'Создать аккаунт V3', build: 'Выпуск клиента', copy: 'Копировать анонс V3', copyFailed: 'Не удалось скопировать автоматически. Выделите и скопируйте текст анонса ниже.', loading: 'Загрузка заявок бета-теста…', retry: 'Повторить', back: 'Магазин V1', announcement: 'БЕТА-ТЕСТ PLAYCROWS V3\n\nОткройте новый класс Gunner во время нашего 7-дневного теста. Присоединяйтесь к V3, изучайте новый класс и помогайте тестировать сервер.' },
}

export function getV3Announcement(language: LanguageCode): string {
  const copy = V3_BETA_COPY[language]
  return `${copy.announcement}\n\n${copy.build}: ${V3_BETA.releaseDate}\n\n${copy.register}\n${V3_BETA.registration}\n\n${copy.pc}\n${V3_BETA.pc}\n\n${copy.android}\n${V3_BETA.android}`
}
