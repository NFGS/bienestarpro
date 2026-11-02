import { act, cleanup, fireEvent, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useIdleLogout } from './useIdleLogout';

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('useIdleLogout (ADR-0021 §Web.6)', () => {
  it('avisa 60 s antes y cierra al cumplirse la inactividad', () => {
    const onExpire = vi.fn();
    const { result } = renderHook(() =>
      useIdleLogout({ timeoutSeconds: 120, onExpire, warningSeconds: 60 }),
    );

    expect(result.current.warning).toBe(false);
    act(() => vi.advanceTimersByTime(59_999));
    expect(result.current.warning).toBe(false);
    expect(onExpire).not.toHaveBeenCalled();

    act(() => vi.advanceTimersByTime(1));
    expect(result.current.warning).toBe(true);
    expect(onExpire).not.toHaveBeenCalled();

    act(() => vi.advanceTimersByTime(59_999));
    expect(onExpire).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(1));
    expect(onExpire).toHaveBeenCalledTimes(1);
  });

  it('cualquier actividad reinicia la cuenta y oculta el aviso', () => {
    const onExpire = vi.fn();
    const { result } = renderHook(() =>
      useIdleLogout({ timeoutSeconds: 120, onExpire, warningSeconds: 60 }),
    );

    act(() => vi.advanceTimersByTime(60_000));
    expect(result.current.warning).toBe(true);

    act(() => {
      fireEvent.keyDown(document, { key: 'a' });
    });
    expect(result.current.warning).toBe(false);

    act(() => vi.advanceTimersByTime(60_000));
    expect(result.current.warning).toBe(true);
    act(() => vi.advanceTimersByTime(60_000));
    expect(onExpire).toHaveBeenCalledTimes(1);
  });

  it('«Seguir aquí» reinicia el temporizador sin cerrar la sesión', () => {
    const onExpire = vi.fn();
    const { result } = renderHook(() =>
      useIdleLogout({ timeoutSeconds: 120, onExpire, warningSeconds: 60 }),
    );

    act(() => vi.advanceTimersByTime(60_000));
    expect(result.current.warning).toBe(true);

    act(() => result.current.stay());
    expect(result.current.warning).toBe(false);

    act(() => vi.advanceTimersByTime(119_999));
    expect(onExpire).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(1));
    expect(onExpire).toHaveBeenCalledTimes(1);
  });

  it('con `null` no programa ningún cierre', () => {
    const onExpire = vi.fn();
    const { result } = renderHook(() =>
      useIdleLogout({ timeoutSeconds: null, onExpire }),
    );

    act(() => vi.advanceTimersByTime(24 * 60 * 60 * 1000));

    expect(result.current.warning).toBe(false);
    expect(onExpire).not.toHaveBeenCalled();
  });
});
