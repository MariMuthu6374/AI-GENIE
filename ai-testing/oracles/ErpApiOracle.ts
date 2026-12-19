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

export interface SalesOrderRecord {
  SalesOrderId: number;
  SONo: string;
  ClientName: string;
  SODate: string;
  Total: number;
  ApprovalStatus: string | null;
  SOStatus: string;
  CreatedBy: number;
}

export interface SalesOrderFilterSpec {
  clientName?: string;
  orderNumber?: string;
  soStatus?: string;
  approvalStatus?: string;
  fromDate?: string;
  toDate?: string;
  latestN?: number;
}

export interface OracleGroundTruth {
  domain: string;
  totalMatchingCount: number;
  returnedCount: number;
  records: Array<Record<string, unknown>>;
  documentNumbers: string[];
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
      documentNumbers: moNumbers,
      moNumbers,
      totalAmountSum,
      retrievalContext: [
        `Total matching Material Out records in ERP: ${totalMatchingCount}`,
        `Total Amount sum across matched slice: ${totalAmountSum}`,
        ...normalizedRecords.map((r) => JSON.stringify(r)),
      ],
    };
  }

  async getSalesOrderGroundTruth(filter: SalesOrderFilterSpec = {}): Promise<OracleGroundTruth> {
    const res = await this.request.post(`${this.baseUrl}/API/sales-crm/SalesOrder/GetAllSalesOrder`, {
      data: {
        CorporateId: this.session.cId,
        UserId: this.session.uId,
        ScreenId: 239,
        CompanyId: this.session.CompanyId,
        FromDate: null,
        ToDate: null,
        DFId: null,
        IsApproval: false,
        IsAdmin: false,
        ClientId: null,
        FilterSoStatusId: null,
        FilterOrderTypeId: null,
        SOStatus: null,
        ApprovalStatus: null,
      },
    });

    if (!res.ok()) {
      throw new Error(`ERP Oracle GetAllSalesOrder failed with HTTP ${res.status()}`);
    }

    const body = (await res.json()) as { Sales?: SalesOrderRecord[] };
    let rows = (body.Sales || []).slice();

    // Sort newest first by SODate DESC, then SalesOrderId DESC
    rows.sort((a, b) => {
      const dateDiff = new Date(b.SODate).getTime() - new Date(a.SODate).getTime();
      return dateDiff !== 0 ? dateDiff : b.SalesOrderId - a.SalesOrderId;
    });

    if (filter.clientName) {
      const needle = filter.clientName.toLowerCase();
      rows = rows.filter((r) => (r.ClientName || '').toLowerCase().includes(needle));
    }
    if (filter.orderNumber) {
      const needle = filter.orderNumber.toLowerCase();
      rows = rows.filter((r) => (r.SONo || '').toLowerCase() === needle);
    }
    if (filter.soStatus) {
      const needle = filter.soStatus.toLowerCase();
      rows = rows.filter((r) => (r.SOStatus || '').toLowerCase() === needle);
    }
    if (filter.approvalStatus) {
      const needle = filter.approvalStatus.toLowerCase();
      rows = rows.filter((r) => (r.ApprovalStatus || 'Approved').toLowerCase() === needle);
    }
    if (filter.fromDate) {
      const fromMs = new Date(filter.fromDate).getTime();
      rows = rows.filter((r) => new Date(r.SODate).getTime() >= fromMs);
    }
    if (filter.toDate) {
      const toMs = new Date(filter.toDate).getTime();
      rows = rows.filter((r) => new Date(r.SODate).getTime() <= toMs);
    }

    const totalMatchingCount = rows.length;
    const sliced = filter.latestN ? rows.slice(0, filter.latestN) : rows;
    const totalAmountSum = Number(
      sliced.reduce((sum, r) => sum + Number(r.Total || 0), 0).toFixed(2)
    );
    const documentNumbers = sliced.map((r) => r.SONo);

    const normalizedRecords = sliced.map((r) => ({
      order_number: r.SONo,
      order_date: r.SODate.slice(0, 10),
      client_name: r.ClientName,
      order_total: Number(Number(r.Total || 0).toFixed(2)),
      so_status: r.SOStatus,
      approval_status: r.ApprovalStatus || 'Approved',
    }));

    return {
      domain: 'sales_order',
      totalMatchingCount,
      returnedCount: sliced.length,
      records: normalizedRecords,
      documentNumbers,
      moNumbers: documentNumbers,
      totalAmountSum,
      retrievalContext: [
        `Total matching Sales Order records in ERP: ${totalMatchingCount}`,
        `Order Total sum across matched slice: ${totalAmountSum}`,
        ...normalizedRecords.map((r) => JSON.stringify(r)),
      ],
    };
  }
}

