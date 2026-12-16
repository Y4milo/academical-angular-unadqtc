import {HttpErrorResponse} from '@angular/common/http';
import {DegreeEditLockInfo} from '../../../services/degrees-titles.service';
import {blockingLock, lockedError, lockLabel, lockOwner, lockTooltip, nextLockExpiry, staleError} from './degree-edit-lock';

describe('degree edit locks', () => {
  const lock = (overrides: Partial<DegreeEditLockInfo> = {}): DegreeEditLockInfo => ({
    user_id: 9, name: 'Luisa Ramos', since: null, expires_at: new Date(Date.now() + 60_000).toISOString(), tab: 'tab-b', ...overrides,
  });

  it('tells this tab, another tab of the same person and somebody else apart', () => {
    expect(lockOwner(lock({tab: 'tab-a'}), 'tab-a', '9')).toBe('this-tab');
    expect(lockOwner(lock(), 'tab-a', '9')).toBe('other-tab');
    expect(lockOwner(lock(), 'tab-a', '5')).toBe('other');
    expect(lockLabel(lock(), 'tab-a', '9')).toBe('Lo tienes abierto en otra pestaña');
    expect(lockLabel(lock(), 'tab-a', '5')).toBe('Luisa Ramos está editando');
    expect(lockTooltip(lock(), 'esta convocatoria', 'tab-a', '9')).toBe('Ya lo tienes abierto en otra pestaña. Ciérralo allí para editar aquí.');
    expect(lockTooltip(lock({since: null}), 'esta convocatoria', 'tab-a', '5')).toBe('Luisa Ramos está editando esta convocatoria. Podrás editarla cuando termine.');
    expect(lockTooltip(lock({since: null}), 'a este estudiante', 'tab-a', '5')).toBe('Luisa Ramos está editando a este estudiante. Podrás editarlo cuando termine.');
  });

  it('does not block with its own lock or with an expired one', () => {
    expect(blockingLock(lock({tab: 'tab-a'}), 'tab-a', '9')).toBeNull();
    expect(blockingLock(lock({expires_at: new Date(Date.now() - 1000).toISOString()}), 'tab-a', '5')).toBeNull();
    expect(blockingLock(lock(), 'tab-a', '5')).not.toBeNull();
  });

  it('says when the first lock frees itself', () => {
    const now = Date.now();
    expect(nextLockExpiry([null, lock({expires_at: new Date(now + 30_000).toISOString()}), lock({expires_at: new Date(now + 90_000).toISOString()})], now)).toBe(30_000);
    expect(nextLockExpiry([null, undefined], now)).toBeNull();
  });

  it('reads the locked and stale answers of the API', () => {
    const locked = new HttpErrorResponse({status: 409, error: {payload: {code: 'locked', message: 'Ocupado', lock: lock()}}});
    const stale = new HttpErrorResponse({status: 409, error: {payload: {code: 'stale', updated_by_name: 'Luisa Ramos', data: {id: 1}}}});
    const other = new HttpErrorResponse({status: 409, error: {payload: {requires_acknowledgement: true}}});

    expect(lockedError(locked)?.message).toBe('Ocupado');
    expect(staleError(stale)).toEqual({data: {id: 1}, updatedBy: 'Luisa Ramos'});
    expect(lockedError(other)).toBeNull();
    expect(staleError(other)).toBeNull();
  });
});
