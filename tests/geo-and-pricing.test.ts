import { describe, it, expect } from 'vitest';
import {
  formatRegionalTierPrice,
  getRegionProfileByCountry,
  inferCountryFromTimezone,
  isValidTimezone,
} from '@/lib/geo/region';
import {
  extractSavedBillingPlan,
  extractSavedRegionCurrency,
} from '@/lib/billing/pricing';

describe('IP geolocation regional profiles', () => {
  it('maps primary African, UK, and US countries with localized currency and compliance', () => {
    const ng = getRegionProfileByCountry('NG');
    expect(ng.currency).toBe('NGN');
    expect(ng.timezone).toBe('Africa/Lagos');
    expect(ng.complianceLabel).toContain('NDPA');
    expect(formatRegionalTierPrice(ng, 'starter', 'monthly')).toBe('₦5,000');
    expect(formatRegionalTierPrice(ng, 'growth', 'annual')).toBe('₦200,000');

    const gh = getRegionProfileByCountry('GH');
    expect(gh.currency).toBe('GHS');
    expect(gh.timezone).toBe('Africa/Accra');
    expect(formatRegionalTierPrice(gh, 'growth', 'monthly')).toBe('GH₵220');

    const ke = getRegionProfileByCountry('KE');
    expect(ke.currency).toBe('KES');
    expect(ke.timezone).toBe('Africa/Nairobi');
    expect(formatRegionalTierPrice(ke, 'prestige', 'monthly')).toBe('KSh6,000');

    const za = getRegionProfileByCountry('ZA');
    expect(za.currency).toBe('ZAR');
    expect(za.complianceLabel).toContain('POPIA');

    const gb = getRegionProfileByCountry('GB');
    expect(gb.currency).toBe('GBP');
    expect(gb.timezone).toBe('Europe/London');
    expect(formatRegionalTierPrice(gb, 'starter', 'monthly')).toBe('£9');

    const us = getRegionProfileByCountry('US');
    expect(us.currency).toBe('USD');
    expect(us.complianceLabel).toContain('FERPA');
    expect(formatRegionalTierPrice(us, 'prestige', 'annual')).toBe('$890');
  });

  it('maps arbitrary ISO countries to INTL USD while preserving real country name and timezone', () => {
    const ae = getRegionProfileByCountry('AE', { city: 'Dubai', timezone: 'Asia/Dubai' });
    expect(ae.profileId).toBe('INTL');
    expect(ae.countryCode).toBe('AE');
    expect(ae.countryName).toBe('United Arab Emirates');
    expect(ae.city).toBe('Dubai');
    expect(ae.currency).toBe('USD');
    expect(ae.timezone).toBe('Asia/Dubai');
  });

  it('validates IANA timezones and infers country fallback', () => {
    expect(isValidTimezone('Europe/London')).toBe(true);
    expect(isValidTimezone('Invalid/Zone')).toBe(false);
    expect(inferCountryFromTimezone('Africa/Accra')).toBe('GH');
    expect(inferCountryFromTimezone('America/Chicago')).toBe('US');
  });
});

describe('Saved billing plan & regional currency extraction', () => {
  it('extracts saved plan and region metadata from portal_toggles', () => {
    const toggles = {
      billing_plan: { tierId: 'growth', cycle: 'annual' },
      region: {
        countryCode: 'GH',
        countryName: 'Ghana',
        currencyCode: 'GHS',
        timezone: 'Africa/Accra',
      },
    };
    expect(extractSavedBillingPlan(toggles)).toEqual({ tierId: 'growth', cycle: 'annual' });
    expect(extractSavedRegionCurrency(toggles)).toEqual({
      countryCode: 'GH',
      countryName: 'Ghana',
      currencyCode: 'GHS',
      timezone: 'Africa/Accra',
    });
  });

  it('falls back safely when portal_toggles is empty or malformed', () => {
    expect(extractSavedBillingPlan(null)).toEqual({ tierId: 'starter', cycle: 'monthly' });
    expect(extractSavedRegionCurrency(undefined)).toEqual({
      countryCode: 'NG',
      countryName: 'Nigeria',
      currencyCode: 'NGN',
      timezone: 'Africa/Lagos',
    });
  });
});
