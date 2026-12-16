import { NotFoundException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { AdminWoService } from './admin-wo.service.js';

describe('AdminWoService', () => {
  const setup = (vendor: unknown) => {
    const vendors = { findOne: vi.fn().mockResolvedValue(vendor), save: vi.fn().mockImplementation(async (v) => v) };
    const audit = { log: vi.fn().mockResolvedValue(undefined) };
    return { svc: new AdminWoService(vendors as never, audit as never), vendors, audit };
  };

  it('menandai vendor sebagai WO dan mencatat audit', async () => {
    const { svc, audit } = setup({ id: 'v1', storeName: 'Toko', isWo: false });
    const res = await svc.setWo('admin1', 'v1', true);
    expect(res.isWo).toBe(true);
    expect(audit.log).toHaveBeenCalledWith('admin1', 'vendor.mark_wo', 'vendor', 'v1', null);
  });

  it('melepas tanda WO', async () => {
    const { svc, audit } = setup({ id: 'v1', storeName: 'Toko', isWo: true });
    await svc.setWo('admin1', 'v1', false);
    expect(audit.log).toHaveBeenCalledWith('admin1', 'vendor.unmark_wo', 'vendor', 'v1', null);
  });

  it('melempar NotFound kalau vendor tidak ada', async () => {
    const { svc } = setup(null);
    await expect(svc.setWo('admin1', 'x', true)).rejects.toBeInstanceOf(NotFoundException);
  });
});