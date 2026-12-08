import { describe, it, expect } from 'vitest';
import { formatCurrency } from './formatCurrency';

describe('formatCurrency', () => {
  it('formats an amount in Indian Rupees', () => {
    expect(formatCurrency(1200)).toBe('₹1,200.00');
  });

  it('formats zero correctly', () => {
    expect(formatCurrency(0)).toBe('₹0.00');
  });

  it('formats large amounts correctly', () => {
    expect(formatCurrency(1200000)).toBe('₹12,00,000.00');
  });
});