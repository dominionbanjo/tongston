import {
  displayAsset,
  formatMinorUnits,
  minorUnitsFromString,
  tokensToMinorUnits,
} from '../../src/core/money';

describe('asset money maths', () => {
  it('converts tokens to integer minor units at the configured rate', () => {
    expect(tokensToMinorUnits(100, 'MOCK_USDT')).toBe(100);
    expect(tokensToMinorUnits(200, 'MOCK_ETH')).toBe(10_000);
    expect(tokensToMinorUnits(20_000, 'MOCK_ETH')).toBe(1_000_000);
  });

  it('floors rather than overpaying when the rate does not divide evenly', () => {
    // 150 tokens at 100 per USDT is 1.5 units -> 150 minor units exactly.
    expect(tokensToMinorUnits(150, 'MOCK_USDT')).toBe(150);
    // 333 tokens at 20000 per ETH is 0.01665 ETH -> 16650 minor units.
    expect(tokensToMinorUnits(333, 'MOCK_ETH')).toBe(16_650);
    // 1 token is one USDT minor unit (0.01), which is exactly one cent.
    expect(tokensToMinorUnits(1, 'MOCK_USDT')).toBe(1);
  });

  it('formats and parses fixed place strings without floating point', () => {
    expect(formatMinorUnits(100, 'MOCK_USDT')).toBe('1.00');
    expect(formatMinorUnits(10_000, 'MOCK_ETH')).toBe('0.010000');
    expect(formatMinorUnits(1, 'MOCK_ETH')).toBe('0.000001');
    expect(displayAsset(100, 'MOCK_USDT')).toBe('1.00 MOCK_USDT');

    expect(minorUnitsFromString('1.00', 'MOCK_USDT')).toBe(100);
    expect(minorUnitsFromString('0.005000', 'MOCK_ETH')).toBe(5_000);
    expect(minorUnitsFromString('12', 'MOCK_USDT')).toBe(1_200);
  });
});
