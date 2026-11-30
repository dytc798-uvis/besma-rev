"""Add annual bonus routes while preserving deployed routes absent from this branch."""
from pathlib import Path
import argparse
import hashlib


def compose(baseline, source):
    marker = "        result['annual']=annual_summary(result['items'],json.loads(annual_path.read_text('utf8')),full_scope)"
    addition = "        result['annual']['can_adjust_bonus']=bool(full_scope and user.id==96)"
    if baseline.count(marker) != 1 or 'class AnnualBonusValues' in baseline:
        raise ValueError('Unexpected or already updated baseline')
    return baseline.replace(marker, marker + '\n' + addition) + '\n\n' + source[source.index('class AnnualBonusValues'):]


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('baseline', type=Path)
    parser.add_argument('output', type=Path)
    parser.add_argument('--expected-sha256', required=True)
    args = parser.parse_args()
    raw = args.baseline.read_bytes()
    if hashlib.sha256(raw).hexdigest() != args.expected_sha256:
        raise ValueError('Baseline changed')
    source = Path(__file__).resolve().parents[1] / 'backend/app/modules/half_year_reviews/routes.py'
    result = compose(raw.decode('utf8'), source.read_text('utf8'))
    compile(result, str(args.output), 'exec')
    args.output.write_text(result, encoding='utf8')
