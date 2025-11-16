import { CircuitBreaker, CircuitState } from '../../utils/circuitBreaker';

describe('CircuitBreaker', () => {
  let breaker: CircuitBreaker;

  beforeEach(() => {
    breaker = new CircuitBreaker('test-service', {
      failureThreshold: 3,
      successThreshold: 2,
      timeout: 1000,
      resetTimeout: 5000,
    });
  });

  it('should start in CLOSED state', () => {
    expect(breaker.getState()).toBe(CircuitState.CLOSED);
  });

  it('should open circuit after threshold failures', async () => {
    const failingFn = async () => {
      throw new Error('Service failed');
    };

    // Trigger failures
    for (let i = 0; i < 3; i++) {
      try {
        await breaker.execute(failingFn);
      } catch (error) {
        // Expected to fail
      }
    }

    expect(breaker.getState()).toBe(CircuitState.OPEN);
  });

  it('should reset failure count on success', async () => {
    const successFn = async () => 'success';

    await breaker.execute(successFn);

    const stats = breaker.getStats();
    expect(stats.failureCount).toBe(0);
  });

  it('should manually reset circuit breaker', () => {
    breaker.reset();

    expect(breaker.getState()).toBe(CircuitState.CLOSED);
    expect(breaker.getStats().failureCount).toBe(0);
  });
});
