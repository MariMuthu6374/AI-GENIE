import { APIRequestContext } from '@playwright/test';
import type { ErpSessionMeta, OracleFilterSpec } from '../types/genie.types';

export interface MaterialOutRecord {
  MOId: number;
  MO_No: string;
  MONo: number;
  MODate: string;
  VendorName: string;
  TotalAmount: number;
  ApprovalStatus: string | null;
  MOStatus: string;
  PONo: string;
  CreatedBy: number;
}

export interface OracleGroundTruth {
  domain: string;
  totalMatchingCount: number;
  returnedCount: number;
  records: Array<Record<string, unknown>>;
  moNumbers: string[];
  totalAmountSum: number;
  retrievalContext: string[];
}

export class ErpApiOracle {
  private readonly baseUrl: string;

  constructor(
    private readonly request: APIRequestContext,
    private readonly session: ErpSessionMeta,
    baseUrl?: string
  ) {
    this.baseUrl = (baseUrl || process.env.ERP_URL || 'https://erpqa.rednote.in').replace(/\/$/, '');
  }

  async getMaterialOutGroundTruth(filter: OracleFilterSpec = {}): Promise<OracleGroundTruth> {
    const res = await this.request.post(`${this.baseUrl}/API/sales-crm/JobOrder/GetAllMaterialOut`, {
      data: {
        UserId: this.session.uId,
        ScreenId: 278,
        CompanyId: this.session.CompanyId,
        FromDate: null,
        ToDate: null,
        DFId: null,
      },
    });

    if (!res.ok()) {
      throw new Error(`ERP Oracle GetAllMaterialOut failed with HTTP ${res.status()}`);
    }

    const body = (await res.json()) as { MaterialOut?: MaterialOutRecord[] };
    let rows = (body.MaterialOut || []).slice();

    // Sort newest first by MODate DESC, then MOId DESC
    rows.sort((a, b) => {
      const dateDiff = new Date(b.MODate).getTime() - new Date(a.MODate).getTime();
      return dateDiff !== 0 ? dateDiff : b.MOId - a.MOId;
    });

    if (filter.vendorName) {
      const needle = filter.vendorName.toLowerCase();
      rows = rows.filter((r) => (r.VendorName || '').toLowerCase().includes(needle));
    }
    if (filter.moNumber) {
      const needle = filter.moNumber.toLowerCase();
      rows = rows.filter((r) => (r.MO_No || '').toLowerCase() === needle);
    }
    if (filter.poNumber) {
      const needle = filter.poNumber.toLowerCase();
      rows = rows.filter((r) => String(r.PONo || '').toLowerCase() === needle);
    }
    if (filter.moStatus) {
      const needle = filter.moStatus.toLowerCase();
      rows = rows.filter((r) => (r.MOStatus || '').toLowerCase() === needle);
    }
    if (filter.fromDate) {
      const fromMs = new Date(filter.fromDate).getTime();
      rows = rows.filter((r) => new Date(r.MODate).getTime() >= fromMs);
    }
    if (filter.toDate) {
      const toMs = new Date(filter.toDate).getTime();
      rows = rows.filter((r) => new Date(r.MODate).getTime() <= toMs);
    }

    const totalMatchingCount = rows.length;
    const sliced = filter.latestN ? rows.slice(0, filter.latestN) : rows;
    const totalAmountSum = Number(
      sliced.reduce((sum, r) => sum + Number(r.TotalAmount || 0), 0).toFixed(2)
    );
    const moNumbers = sliced.map((r) => r.MO_No);

    const normalizedRecords = sliced.map((r) => ({
      mo_number: r.MO_No,
      mo_date: r.MODate.slice(0, 10),
      vendor_name: r.VendorName,
      po_number: r.PONo,
      total_amount: r.TotalAmount,
      mo_status: r.MOStatus,
    }));

    return {
      domain: 'material_out',
      totalMatchingCount,
      returnedCount: sliced.length,
      records: normalizedRecords,
      moNumbers,
      totalAmountSum,
      retrievalContext: [
        `Total matching Material Out records in ERP: ${totalMatchingCount}`,
        `Total Amount sum across matched slice: ${totalAmountSum}`,
        ...normalizedRecords.map((r) => JSON.stringify(r)),
      ],
    };
  }
}

