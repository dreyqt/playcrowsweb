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
    resultsHint: 'Rejected claims can be corrected and resubmitted immediately, even after new claims close. Approved claims allow another request after a 24-hour cooldown from their submission time.',
    formHint: 'Review the rejection note, correct your information or proof, then confirm and submit again.',
    rules: 'After approval, you can submit for this event again once 24 hours have passed since that claim was submitted. Rejected claims can be corrected and resubmitted immediately; wait for any claim already under review.',
    closedNotice: 'New claims are closed. If your claim was rejected, you can still correct and resubmit it.',
    approved: 'This event is on a 24-hour cooldown from the submission time of your approved claim. Please try again after the cooldown ends.',
    underReview: 'Your claim for this event is still under review. Please wait for its result before submitting again.',
    newClaimsClosed: 'New claims are closed. Only previously rejected claims can be resubmitted.',
  },
  ko: {
    action: '수정 후 다시 제출',
    resultsHint: '신규 신청이 마감된 후에도 반려된 신청은 수정하여 즉시 다시 제출할 수 있습니다. 승인된 신청은 해당 신청의 제출 시점부터 24시간이 지나면 다시 신청할 수 있습니다.',
    formHint: '반려 사유를 확인하고 정보나 증빙을 수정한 뒤, 확인란에 체크하고 다시 제출해 주세요.',
    rules: '신청이 승인되면 해당 신청을 제출한 시점부터 24시간이 지난 후 같은 이벤트에 다시 신청할 수 있습니다. 반려된 신청은 수정하여 즉시 다시 제출할 수 있으며, 검토 중인 신청은 결과를 기다려 주세요.',
    closedNotice: '신규 신청이 마감되었습니다. 반려된 신청은 계속 수정하여 다시 제출할 수 있습니다.',
    approved: '이 이벤트는 승인된 신청의 제출 시점부터 24시간의 대기 시간이 적용됩니다. 대기 시간이 끝난 후 다시 신청해 주세요.',
    underReview: '이 이벤트의 신청이 아직 검토 중입니다. 결과가 나온 후 다시 제출해 주세요.',
    newClaimsClosed: '신규 신청이 마감되었습니다. 이전에 반려된 신청만 다시 제출할 수 있습니다.',
  },
  th: {
    action: 'แก้ไขและส่งอีกครั้ง',
    resultsHint: 'คำขอที่ถูกปฏิเสธสามารถแก้ไขและส่งใหม่ได้ทันทีแม้ปิดรับคำขอใหม่แล้ว คำขอที่ได้รับอนุมัติสามารถส่งคำขอครั้งใหม่ได้เมื่อครบ 24 ชั่วโมงนับจากเวลาส่งคำขอเดิม',
    formHint: 'อ่านเหตุผลที่ถูกปฏิเสธ แก้ไขข้อมูลหรือหลักฐาน แล้วทำเครื่องหมายยืนยันและส่งอีกครั้ง',
    rules: 'เมื่อคำขอได้รับอนุมัติ คุณสามารถส่งคำขอสำหรับกิจกรรมเดิมได้อีกครั้งเมื่อครบ 24 ชั่วโมงนับจากเวลาส่งคำขอนั้น คำขอที่ถูกปฏิเสธสามารถแก้ไขและส่งใหม่ได้ทันที หากคำขอยังอยู่ระหว่างการตรวจสอบ โปรดรอผลก่อน',
    closedNotice: 'ปิดรับคำขอใหม่แล้ว หากคำขอของคุณถูกปฏิเสธ คุณยังสามารถแก้ไขและส่งใหม่ได้',
    approved: 'กิจกรรมนี้มีคูลดาวน์ 24 ชั่วโมงนับจากเวลาส่งคำขอที่ได้รับอนุมัติของคุณ โปรดลองอีกครั้งเมื่อครบกำหนด',
    underReview: 'คำขอของคุณสำหรับกิจกรรมนี้ยังอยู่ระหว่างการตรวจสอบ โปรดรอผลก่อนส่งอีกครั้ง',
    newClaimsClosed: 'ปิดรับคำขอใหม่แล้ว ส่งใหม่ได้เฉพาะคำขอที่เคยถูกปฏิเสธเท่านั้น',
  },
  pt: {
    action: 'Corrigir e reenviar',
    resultsHint: 'Solicitações rejeitadas podem ser corrigidas e reenviadas imediatamente, mesmo após o encerramento de novas inscrições. Após a aprovação, uma nova solicitação é permitida quando passarem 24 horas desde o envio da anterior.',
    formHint: 'Leia o motivo da rejeição, corrija seus dados ou provas e marque a confirmação antes de reenviar.',
    rules: 'Após a aprovação, você pode solicitar este evento novamente quando passarem 24 horas desde o envio da solicitação aprovada. Solicitações rejeitadas podem ser corrigidas e reenviadas imediatamente; aguarde o resultado das que ainda estão em análise.',
    closedNotice: 'Novas inscrições estão encerradas. Se sua solicitação foi rejeitada, você ainda pode corrigi-la e reenviá-la.',
    approved: 'Este evento tem um intervalo de 24 horas a partir do envio da sua solicitação aprovada. Tente novamente quando esse prazo terminar.',
    underReview: 'Sua solicitação para este evento ainda está em análise. Aguarde o resultado antes de enviar novamente.',
    newClaimsClosed: 'Novas inscrições estão encerradas. Apenas solicitações anteriormente rejeitadas podem ser reenviadas.',
  },
  'zh-TW': {
    action: '修改並重新提交',
    resultsHint: '即使新申請已截止，已退回的申請仍可修改並立即重新提交。申請獲准後，自該申請提交時間起滿 24 小時即可再次申請。',
    formHint: '請查看退回原因，修改資料或證明，勾選確認後重新提交。',
    rules: '申請獲准後，自該申請提交時間起滿 24 小時即可再次申請同一活動。已退回的申請可修改並立即重新提交；仍在審核中的申請請先等待結果。',
    closedNotice: '新申請已截止。若你的申請已被退回，仍可修改並重新提交。',
    approved: '此活動的冷卻時間為已獲准申請提交後的 24 小時，請在冷卻結束後再次申請。',
    underReview: '你在此活動的申請仍在審核中，請等待結果後再提交。',
    newClaimsClosed: '新申請已截止。僅可重新提交先前被退回的申請。',
  },
  ru: {
    action: 'Исправить и отправить снова',
    resultsHint: 'Отклонённую заявку можно исправить и сразу отправить снова даже после закрытия новых заявок. После одобрения новую заявку можно подать через 24 часа с момента отправки одобренной заявки.',
    formHint: 'Прочитайте причину отклонения, исправьте данные или подтверждения, затем отметьте согласие и отправьте заявку снова.',
    rules: 'После одобрения заявку на это событие можно подать снова, когда пройдёт 24 часа с момента отправки одобренной заявки. Отклонённые заявки можно исправлять и сразу отправлять снова; если заявка ещё проверяется, дождитесь результата.',
    closedNotice: 'Приём новых заявок закрыт. Если вашу заявку отклонили, её всё ещё можно исправить и отправить снова.',
    approved: 'Для этого события действует 24-часовой перерыв с момента отправки вашей одобренной заявки. Попробуйте снова после его окончания.',
    underReview: 'Ваша заявка для этого события ещё проверяется. Дождитесь результата, прежде чем отправлять её снова.',
    newClaimsClosed: 'Приём новых заявок закрыт. Повторно отправить можно только ранее отклонённые заявки.',
  },
}
