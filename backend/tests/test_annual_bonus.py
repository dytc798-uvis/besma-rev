import copy
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
from app.modules.half_year_reviews import annual_bonus
from app.modules.half_year_reviews.annual_scores import summary


class AnnualBonusTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.root = Path(self.temp.name)
        self.config = {'year': 2026, 'h1': [{'public_id': 'signed', 'score': 80}],
                       'cooperation_policy': {'submission_deadline': '2026-12-05'},
                       'annual_adjustments': {'signed': {'values': {'prior_year_grade': 1, 'late_reporting': 3},
                           'cooperation': {'receipt': {'status': 'VERIFIED', 'received': True, 'evidence': ['receipt']}}}}}
        self.path = self.root / 'annual-ranking-2026.json'
        self.path.write_text(json.dumps(self.config), 'utf8')
        self.snapshot = self.root / 'signed-assessment.pdf'
        self.snapshot.write_bytes(b'original signed assessment')

    def tearDown(self):
        self.temp.cleanup()

    def request(self, key='annual-bonus-12345678', value=3.25):
        return {'version': annual_bonus.view(json.loads(self.path.read_text()), 'signed')['version'],
                'request_key': key, 'values': {'prior_year_grade': 1, 'safety_cooperation': value, 'contractor_award': None},
                'reason': '보완자료 이행 확인'}

    def test_annual_only_signed_score_and_deductions_preserved(self):
        before = copy.deepcopy(self.config)
        result = annual_bonus.save(self.root, 2026, 'signed', self.request(), 96, '정상익')
        saved = json.loads(self.path.read_text())
        self.assertEqual(saved['h1'], before['h1'])
        self.assertEqual(saved['annual_adjustments']['signed']['values']['late_reporting'], 3)
        self.assertEqual(self.snapshot.read_bytes(), b'original signed assessment')
        self.assertEqual(result['cooperation_basis']['value'], 3)
        self.assertEqual(next(x['value'] for x in result['adjustments']['items'] if x['key'] == 'safety_cooperation'), 3.25)
        row = {'public_id': 'signed', 'site': '서명현장', 'state': '점수 확정',
               'signature_state': '서명 완료', 'scores': {'total': 90}}
        item = summary([row], saved)['items'][0]
        self.assertEqual(item['first_half'], 80)
        self.assertEqual(item['second_half'], 90)
        self.assertEqual(item['annual_score'], 86.25)
        self.assertEqual(item['signature_state'], '서명 완료')

    def test_duplicate_is_not_a_second_award(self):
        body = self.request()
        annual_bonus.save(self.root, 2026, 'signed', body, 96, '정상익')
        annual_bonus.save(self.root, 2026, 'signed', body, 96, '정상익')
        self.assertEqual(len(json.loads(self.path.read_text())['bonus_adjustment_history']), 1)
        body['reason'] = '다른 요청'
        with self.assertRaises(ValueError): annual_bonus.save(self.root, 2026, 'signed', body, 96, '정상익')

    def test_stale_update_does_not_overwrite(self):
        one, two = self.request(), self.request('annual-bonus-87654321')
        annual_bonus.save(self.root, 2026, 'signed', one, 96, '정상익')
        with self.assertRaises(annual_bonus.BonusConflict):
            annual_bonus.save(self.root, 2026, 'signed', two, 96, '정상익')

    def test_reset_to_receipt_basis_keeps_history(self):
        annual_bonus.save(self.root, 2026, 'signed', self.request(), 96, '정상익')
        result = annual_bonus.save(self.root, 2026, 'signed', self.request('annual-bonus-reset123', None), 96, '정상익')
        self.assertEqual(len(result['history']), 2)
        self.assertEqual(next(x['value'] for x in result['adjustments']['items'] if x['key'] == 'safety_cooperation'), 3)
        self.assertNotIn('cooperation_override', json.loads(self.path.read_text())['annual_adjustments']['signed'])

    def test_limits_reason_and_authority(self):
        original = self.path.read_bytes()
        for value in [10.01, -1, True, float('nan')]:
            with self.assertRaises(ValueError): annual_bonus.save(self.root, 2026, 'signed', self.request(value=value), 96, '정상익')
        body = self.request(); body['reason'] = '  '
        with self.assertRaises(ValueError): annual_bonus.save(self.root, 2026, 'signed', body, 96, '정상익')
        with self.assertRaises(PermissionError): annual_bonus.save(self.root, 2026, 'signed', self.request(), 523, '조영흠')
        self.assertEqual(self.path.read_bytes(), original)

    def test_failed_replace_preserves_original(self):
        original = self.path.read_bytes()
        with patch.object(annual_bonus.os, 'replace', side_effect=OSError('disk failure')):
            with self.assertRaises(OSError): annual_bonus.save(self.root, 2026, 'signed', self.request(), 96, '정상익')
        self.assertEqual(self.path.read_bytes(), original)
        self.assertFalse(list(self.root.glob('*.tmp')))

    def test_deadline_and_unverified_notice_are_not_rewritten(self):
        result = annual_bonus.save(self.root, 2026, 'signed', self.request(value=4.1), 96, '정상익')
        self.assertEqual(result['submission_deadline'], '2026-12-05')
        self.assertIsNone(result['cooperation_basis']['notice'])
        self.assertTrue(result['cooperation_basis']['pending'])


if __name__ == '__main__': unittest.main()
