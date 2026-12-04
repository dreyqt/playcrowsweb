import type { LanguageCode } from '../i18n'

export const V3_BETA_RETRY: Record<LanguageCode, {
  action: string
  resultsHint: string
  formHint: string
  rules: string
  closedNotice: string
  approved: string
  underReview: string
  newClaimsClosed: string
}> = {
  en: {
    action: 'Correct and resubmit',
    resultsHint: 'Rejected claims can be corrected and resubmitted even after new claims close. Each event can be approved only once.',
    formHint: 'Review the rejection note, correct your information or proof, then confirm and submit again.',
    rules: 'Each event can be approved once. Rejected claims can be corrected and resubmitted; wait for any claim already under review.',
    closedNotice: 'New claims are closed. If your claim was rejected, you can still correct and resubmit it.',
    approved: 'You already have an approved claim for this event.',
    underReview: 'Your claim for this event is still under review. Please wait for its result before submitting again.',
    newClaimsClosed: 'New claims are closed. Only previously rejected claims can be resubmitted.',
  },
  ko: {
    action: '수정 후 다시 제출',
    resultsHint: '신규 신청이 마감된 후에도 반려된 신청은 수정하여 다시 제출할 수 있습니다. 각 이벤트는 한 번만 승인받을 수 있습니다.',
    formHint: '반려 사유를 확인하고 정보나 증빙을 수정한 뒤, 확인란에 체크하고 다시 제출해 주세요.',
    rules: '각 이벤트는 한 번만 승인받을 수 있습니다. 반려된 신청은 수정하여 다시 제출할 수 있으며, 검토 중인 신청은 결과를 기다려 주세요.',
    closedNotice: '신규 신청이 마감되었습니다. 반려된 신청은 계속 수정하여 다시 제출할 수 있습니다.',
    approved: '이 이벤트에서 이미 승인된 신청이 있습니다.',
    underReview: '이 이벤트의 신청이 아직 검토 중입니다. 결과가 나온 후 다시 제출해 주세요.',
    newClaimsClosed: '신규 신청이 마감되었습니다. 이전에 반려된 신청만 다시 제출할 수 있습니다.',
  },
  th: {
    action: 'แก้ไขและส่งอีกครั้ง',
    resultsHint: 'คำขอที่ถูกปฏิเสธสามารถแก้ไขและส่งใหม่ได้แม้ปิดรับคำขอใหม่แล้ว แต่ละกิจกรรมจะอนุมัติได้เพียงครั้งเดียว',
    formHint: 'อ่านเหตุผลที่ถูกปฏิเสธ แก้ไขข้อมูลหรือหลักฐาน แล้วทำเครื่องหมายยืนยันและส่งอีกครั้ง',
    rules: 'แต่ละกิจกรรมจะอนุมัติได้เพียงครั้งเดียว คำขอที่ถูกปฏิเสธสามารถแก้ไขและส่งใหม่ได้ หากคำขอยังอยู่ระหว่างการตรวจสอบ โปรดรอผลก่อน',
    closedNotice: 'ปิดรับคำขอใหม่แล้ว หากคำขอของคุณถูกปฏิเสธ คุณยังสามารถแก้ไขและส่งใหม่ได้',
    approved: 'คุณมีคำขอที่ได้รับอนุมัติสำหรับกิจกรรมนี้แล้ว',
    underReview: 'คำขอของคุณสำหรับกิจกรรมนี้ยังอยู่ระหว่างการตรวจสอบ โปรดรอผลก่อนส่งอีกครั้ง',
    newClaimsClosed: 'ปิดรับคำขอใหม่แล้ว ส่งใหม่ได้เฉพาะคำขอที่เคยถูกปฏิเสธเท่านั้น',
  },
  pt: {
    action: 'Corrigir e reenviar',
    resultsHint: 'Solicitações rejeitadas podem ser corrigidas e reenviadas mesmo após o encerramento de novas inscrições. Cada evento só pode ser aprovado uma vez.',
    formHint: 'Leia o motivo da rejeição, corrija seus dados ou provas e marque a confirmação antes de reenviar.',
    rules: 'Cada evento pode ser aprovado uma vez. Solicitações rejeitadas podem ser corrigidas e reenviadas; aguarde o resultado das que ainda estão em análise.',
    closedNotice: 'Novas inscrições estão encerradas. Se sua solicitação foi rejeitada, você ainda pode corrigi-la e reenviá-la.',
    approved: 'Você já tem uma solicitação aprovada para este evento.',
    underReview: 'Sua solicitação para este evento ainda está em análise. Aguarde o resultado antes de enviar novamente.',
    newClaimsClosed: 'Novas inscrições estão encerradas. Apenas solicitações anteriormente rejeitadas podem ser reenviadas.',
  },
  'zh-TW': {
    action: '修改並重新提交',
    resultsHint: '即使新申請已截止，已退回的申請仍可修改並重新提交。每項活動僅可獲准一次。',
    formHint: '請查看退回原因，修改資料或證明，勾選確認後重新提交。',
    rules: '每項活動僅可獲准一次。已退回的申請可修改並重新提交；仍在審核中的申請請先等待結果。',
    closedNotice: '新申請已截止。若你的申請已被退回，仍可修改並重新提交。',
    approved: '你在此活動已有獲准的申請。',
    underReview: '你在此活動的申請仍在審核中，請等待結果後再提交。',
    newClaimsClosed: '新申請已截止。僅可重新提交先前被退回的申請。',
  },
  ru: {
    action: 'Исправить и отправить снова',
    resultsHint: 'Отклонённую заявку можно исправить и отправить снова даже после закрытия новых заявок. Для каждого события одобрение возможно только один раз.',
    formHint: 'Прочитайте причину отклонения, исправьте данные или подтверждения, затем отметьте согласие и отправьте заявку снова.',
    rules: 'Для каждого события одобрение возможно один раз. Отклонённые заявки можно исправлять и отправлять снова; если заявка ещё проверяется, дождитесь результата.',
    closedNotice: 'Приём новых заявок закрыт. Если вашу заявку отклонили, её всё ещё можно исправить и отправить снова.',
    approved: 'У вас уже есть одобренная заявка для этого события.',
    underReview: 'Ваша заявка для этого события ещё проверяется. Дождитесь результата, прежде чем отправлять её снова.',
    newClaimsClosed: 'Приём новых заявок закрыт. Повторно отправить можно только ранее отклонённые заявки.',
  },
}
