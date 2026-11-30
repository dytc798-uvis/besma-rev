"""Annual safety-office cooperation: verified notice participation and receipts."""
from decimal import Decimal, ROUND_HALF_UP

POLICY = {'maximum': 10, 'notice_maximum': 7, 'receipt_maximum': 3}


def score(record):
    notice = record.get('notice') or {}
    receipt = record.get('receipt') or {}
    notice_points = receipt_points = None
    if notice.get('status') == 'VERIFIED':
        done, required = notice.get('participated'), notice.get('required')
        if (type(done) is not int or type(required) is not int
                or required <= 0 or not 0 <= done <= required or not notice.get('evidence')):
            raise ValueError('COOPERATION_NOTICE_EVIDENCE_INVALID')
        notice_points = float((Decimal(done) * 7 / Decimal(required)).quantize(
            Decimal('.01'), rounding=ROUND_HALF_UP))
    if receipt.get('status') == 'VERIFIED':
        if type(receipt.get('received')) is not bool or not receipt.get('evidence'):
            raise ValueError('COOPERATION_RECEIPT_EVIDENCE_INVALID')
        receipt_points = 3 if receipt['received'] else 0
    known = [p for p in (notice_points, receipt_points) if p is not None]
    pending = notice_points is None or receipt_points is None
    notes = [('공지 참여 '+str(notice_points)+'점 / 7점') if notice_points is not None else '공지 참여 확인 중',
             ('반기자료 접수 '+str(receipt_points)+'점 / 3점') if receipt_points is not None else '반기자료 접수 확인 중']
    return {'value': float(sum(known)) if known else None, 'pending': pending,
            'note': ' · '.join(notes), 'notice': notice_points, 'receipt': receipt_points,
            'as_of': record.get('as_of')}
