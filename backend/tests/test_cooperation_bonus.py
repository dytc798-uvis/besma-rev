import unittest
from app.modules.half_year_reviews.cooperation_bonus import score
from app.modules.half_year_reviews.aggregate_scores import adjustments
from app.modules.half_year_reviews.annual_scores import summary


class CooperationBonusTests(unittest.TestCase):
    def receipt(self):
        return {'status': 'VERIFIED', 'received': True, 'evidence': ['receipt-hash']}

    def test_unverified_is_not_zero(self):
        self.assertIsNone(score({})['value'])
        result = score({'receipt': self.receipt()})
        self.assertEqual(result['value'], 3)
        self.assertIsNone(result['notice'])
        self.assertTrue(result['pending'])

    def test_seven_plus_three_and_cap(self):
        record = {'notice': {'status': 'VERIFIED', 'participated': 4,
                            'required': 4, 'evidence': ['notice-record']},
                  'receipt': self.receipt()}
        self.assertEqual(score(record)['value'], 10)
        record['notice']['participated'] = 2
        self.assertEqual(score(record)['value'], 6.5)
        record['notice']['participated'] = 5
        with self.assertRaises(ValueError): score(record)

    def test_receipt_duplicates_do_not_add_points(self):
        receipt = self.receipt()
        receipt['evidence'] *= 4
        self.assertEqual(score({'receipt': receipt})['value'], 3)

    def test_no_verified_without_evidence(self):
        with self.assertRaises(ValueError):
            score({'receipt': {'status': 'VERIFIED', 'received': True}})
        with self.assertRaises(ValueError):
            score({'notice': {'status': 'VERIFIED', 'participated': 1,
                              'required': 0, 'evidence': ['x']}})

    def test_retired_category_only_in_historical_h1(self):
        with self.assertRaises(ValueError):
            adjustments({'values': {'near_miss_sharing': 4}})
        self.assertEqual(adjustments({'values': {'near_miss_sharing': 4}}, legacy=True)['net'], 4)
        with self.assertRaises(ValueError):
            adjustments({'values': {'safety_cooperation': 11}})

    def test_annual_once_historical_base_preserved(self):
        config = {'year': 2026, 'h1': [{'public_id': 'a', 'score': 84,
            'included_adjustments': {'values': {'near_miss_sharing': 4}}}],
            'annual_adjustments': {'a': {'values': {'prior_year_grade': 1},
                'cooperation': {'receipt': self.receipt()}}}}
        row = {'public_id': 'a', 'site': '현장', 'state': '점수 확정',
               'scores': {'total': 90}, 'signature_state': '서명 완료'}
        result = summary([row], config)['items'][0]
        self.assertEqual(result['first_half'], 80)
        self.assertEqual(result['base_average'], 85)
        self.assertEqual(result['annual_score'], 89)
        self.assertEqual(row['scores']['total'], 90)
        self.assertEqual(result['signature_state'], '서명 완료')

    def test_decimal_average_rounding_preserved(self):
        row = {'public_id': 'a', 'site': '현장', 'state': '평가 중', 'scores': {'total': 83.98}}
        result = summary([row], {'year': 2026, 'h1': [{'public_id': 'a', 'score': 84.33}]})
        self.assertEqual(result['items'][0]['annual_score'], 84.16)


if __name__ == '__main__': unittest.main()
