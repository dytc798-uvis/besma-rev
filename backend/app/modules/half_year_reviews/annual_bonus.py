"""Audited annual bonus edits, independent of signed assessment snapshots."""
from contextlib import contextmanager
from datetime import datetime, timezone
from decimal import Decimal, ROUND_HALF_UP
from pathlib import Path
import copy
import hashlib
import json
import math
import os
import uuid

LIMITS = {'prior_year_grade': 3, 'safety_cooperation': 10, 'contractor_award': 10}


class BonusConflict(ValueError):
    pass


def encoded(value):
    return json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(',', ':'), allow_nan=False)


def version(config, public_id):
    material = {'record': config.get('annual_adjustments', {}).get(public_id, {}),
                'policy': config.get('cooperation_policy', {}),
                'history': [r['request_key'] for r in config.get('bonus_adjustment_history', []) if r['public_id'] == public_id]}
    return hashlib.sha256(encoded(material).encode()).hexdigest()


def view(config, public_id):
    from .aggregate_scores import adjustments
    from .cooperation_bonus import score
    record = config.get('annual_adjustments', {}).get(public_id, {})
    override = record.get('cooperation_override')
    return {'version': version(config, public_id), 'adjustments': adjustments(record),
            'values': {key: (override['value'] if override else None) if key == 'safety_cooperation'
                       else record.get('values', {}).get(key) for key in LIMITS},
            'cooperation_basis': score(record.get('cooperation') or {}),
            'history': [r for r in config.get('bonus_adjustment_history', []) if r['public_id'] == public_id],
            'submission_deadline': config.get('cooperation_policy', {}).get('submission_deadline')}


@contextmanager
def locked(root):
    path = Path(root) / '.annual-bonus.lock'
    descriptor = os.open(path, os.O_CREAT | os.O_RDWR, 0o600)
    with os.fdopen(descriptor, 'r+b') as handle:
        if os.name == 'nt':
            import msvcrt
            if path.stat().st_size == 0:
                handle.write(b'0'); handle.flush()
            handle.seek(0); msvcrt.locking(handle.fileno(), msvcrt.LK_LOCK, 1)
        else:
            import fcntl
            fcntl.flock(handle, fcntl.LOCK_EX)
        try:
            yield
        finally:
            if os.name == 'nt':
                handle.seek(0); msvcrt.locking(handle.fileno(), msvcrt.LK_UNLCK, 1)
            else:
                fcntl.flock(handle, fcntl.LOCK_UN)


def save(root, year, public_id, body, actor_id, actor_name, *, safety_office_authorized=False):
    if actor_id != 96 and not safety_office_authorized:
        raise PermissionError('BONUS_OWNER_REQUIRED')
    values = body['values']
    if set(values) != set(LIMITS):
        raise ValueError('BONUS_FIELDS_INVALID')
    clean = {}
    for key, value in values.items():
        if value is not None:
            if type(value) not in {int, float} or not math.isfinite(value) or not 0 <= value <= LIMITS[key]:
                raise ValueError('BONUS_VALUE_INVALID')
            value = float(Decimal(str(value)).quantize(Decimal('.01'), rounding=ROUND_HALF_UP))
        clean[key] = value
    reason = body['reason'].strip()
    if not reason:
        raise ValueError('BONUS_REASON_REQUIRED')
    intent = hashlib.sha256(encoded({'values': clean, 'reason': reason, 'public_id': public_id}).encode()).hexdigest()
    path = Path(root) / f'annual-ranking-{year}.json'
    with locked(root):
        original = path.read_bytes()
        config = json.loads(original)
        if config['year'] != year:
            raise ValueError('BONUS_YEAR_INVALID')
        history = config.setdefault('bonus_adjustment_history', [])
        duplicate = next((r for r in history if r['actor_id'] == actor_id and r['request_key'] == body['request_key']), None)
        if duplicate:
            if duplicate['intent'] != intent:
                raise ValueError('BONUS_REQUEST_REUSED')
            return view(config, public_id)
        if body['version'] != version(config, public_id):
            raise BonusConflict('BONUS_CHANGED')
        prior = view(config, public_id)
        record = config.setdefault('annual_adjustments', {}).setdefault(public_id, {'values': {}})
        old = copy.deepcopy({key: record.get(key) for key in ['values', 'cooperation_override']})
        stamp = datetime.now(timezone.utc).isoformat()
        for key, value in clean.items():
            if key == 'safety_cooperation':
                if value is None:
                    record.pop('cooperation_override', None)
                else:
                    record['cooperation_override'] = {'value': value, 'reason': reason, 'at': stamp,
                                                      'actor_id': actor_id, 'by': actor_name}
            else:
                record.setdefault('values', {})[key] = value
        history.append({'public_id': public_id, 'at': stamp, 'actor_id': actor_id, 'by': actor_name,
                        'request_key': body['request_key'], 'intent': intent, 'reason': reason,
                        'before': old, 'after': copy.deepcopy({key: record.get(key) for key in ['values', 'cooperation_override']}),
                        'before_net': prior['adjustments']['net'],
                        'after_net': view(config, public_id)['adjustments']['net']})
        result = view(config, public_id)
        raw = (encoded(config) + '\n').encode()
        stat = path.stat()
        temporary = path.with_name(path.name + '.' + uuid.uuid4().hex + '.tmp')
        try:
            with temporary.open('xb') as handle:
                handle.write(raw); handle.flush(); os.fsync(handle.fileno())
            if hasattr(os, 'chown'):
                os.chown(temporary, stat.st_uid, stat.st_gid)
            temporary.chmod(stat.st_mode & 0o777)
            if path.read_bytes() != original:
                raise BonusConflict('BONUS_CHANGED')
            os.replace(temporary, path)
        finally:
            if temporary.exists():
                temporary.unlink()
        return result
