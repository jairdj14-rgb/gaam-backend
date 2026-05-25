import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { RequestContext } from '../common/request-context';
import * as ExcelJS from 'exceljs';
import PDFDocument from 'pdfkit';

@Injectable()
export class ReportsService {
  constructor(private prisma: PrismaService) {}

  async getVisits({ from, to }: { from: string; to: string }) {
    const user = RequestContext.getUser();

    const start = new Date(`${from}T00:00:00`);
    const end = new Date(`${to}T23:59:59.999`);

    return this.prisma.zoneEvent.findMany({
      where: {
        createdAt: {
          gte: start,
          lte: end,
        },

        zone: {
          companyId: user.companyId,
        },
      },

      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },

        zone: {
          select: {
            id: true,
            name: true,
          },
        },
      },

      orderBy: {
        createdAt: 'asc',
      },
    });
  }
  async exportVisitsToExcel({ from, to }: { from: string; to: string }) {
    const { visits, metrics } = await this.getVisitsSummary({ from, to });

    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet('Visitas');

    //  RESUMEN ARRIBA
    sheet.addRow(['REPORTE DE VISITAS']);
    sheet.addRow([]);
    sheet.addRow(['Total visitas', metrics.totalVisits]);
    sheet.addRow(['Tiempo total (min)', metrics.totalTime]);
    sheet.addRow(['Promedio (min)', metrics.avgTime]);
    sheet.addRow([]);

    //  HEADER
    const headerRow = sheet.addRow([
      'Usuario',
      'Zona',
      'Entrada',
      'Salida',
      'Duración (min)',
    ]);

    //  HEADER ESTILO (SOLO columnas usadas)
    headerRow.eachCell((cell) => {
      cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
      cell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FF2563EB' },
      };
      cell.alignment = { horizontal: 'center' };
    });

    //  DATA
    visits.forEach((v) => {
      sheet.addRow([
        v.user,
        v.zone,
        new Date(v.entryTime).toLocaleString(),
        new Date(v.exitTime).toLocaleString(),
        v.durationMinutes,
      ]);
    });

    //  AUTO WIDTH (esto arregla lo feo)
    sheet.columns.forEach((col) => {
      let maxLength = 10;
      col.eachCell?.((cell) => {
        const val = cell.value?.toString() || '';
        if (val.length > maxLength) maxLength = val.length;
      });
      col.width = maxLength + 2;
    });

    //  BORDES SOLO EN DATA
    sheet.eachRow((row, i) => {
      if (i >= 6) {
        row.eachCell((cell) => {
          cell.border = {
            top: { style: 'thin' },
            left: { style: 'thin' },
            bottom: { style: 'thin' },
            right: { style: 'thin' },
          };
        });
      }
    });

    return workbook;
  }

  async getVisitsSummary({
    from,
    to,
    userId,
    zoneId,
  }: {
    from: string;
    to: string;
    userId?: string;
    zoneId?: string;
  }) {
    const user = RequestContext.getUser();

    const start = new Date(`${from}T00:00:00`);
    const end = new Date(`${to}T23:59:59.999`);

    const events = await this.prisma.zoneEvent.findMany({
      where: {
        createdAt: {
          gte: start,
          lte: end,
        },
        ...(userId && { userId }),
        ...(zoneId && { zoneId }),
        zone: {
          companyId: user.companyId,
        },
      },
      include: {
        user: true,
        zone: true,
      },
      orderBy: {
        createdAt: 'asc',
      },
    });

    type Visit = {
      user: string;
      userId: string;
      zone: string;
      zoneId: string;
      entryTime: Date;
      exitTime: Date;
      durationMinutes: number;
    };

    const visits: Visit[] = [];
    const activeVisits: any = {};

    for (const event of events) {
      const key = `${event.userId}-${event.zoneId}`;

      if (event.type === 'ENTER' && !activeVisits[key]) {
        activeVisits[key] = event;
      }

      if (event.type === 'EXIT' && activeVisits[key]) {
        const enter = activeVisits[key];

        const duration =
          new Date(event.createdAt).getTime() -
          new Date(enter.createdAt).getTime();

        visits.push({
          user: enter.user.name,
          userId: enter.userId,
          zone: enter.zone.name,
          zoneId: enter.zoneId,
          entryTime: enter.createdAt,
          exitTime: event.createdAt,
          durationMinutes: Math.floor(duration / 60000),
        });
        delete activeVisits[key];
      }
    }
    //  cerrar visitas abiertas (si no hubo EXIT)
    for (const key in activeVisits) {
      const enter = activeVisits[key];

      visits.push({
        user: enter.user.name,
        userId: enter.userId,
        zone: enter.zone.name,
        zoneId: enter.zoneId,
        entryTime: enter.createdAt,
        exitTime: new Date(),
        durationMinutes: Math.floor(
          (Date.now() - new Date(enter.createdAt).getTime()) / 60000,
        ),
      });
    }

    // MÉTRICAS
    const totalVisits = visits.length;

    const totalTime = visits.reduce((acc, v) => acc + v.durationMinutes, 0);

    const avgTime = totalVisits ? Math.round(totalTime / totalVisits) : 0;

    return {
      visits,
      metrics: {
        totalVisits,
        totalTime,
        avgTime,
      },
    };
  }

  async exportVisitsToPDF(query: any) {
    const { visits, metrics } = await this.getVisitsSummary(query);

    const doc = new PDFDocument({ margin: 40 });

    // HEADER reutilizable
    const drawHeader = () => {
      doc
        .fontSize(16)
        .fillColor('#111827')
        .text('Reporte de Visitas', { align: 'center' });

      doc.moveDown(0.5);

      doc
        .fontSize(10)
        .fillColor('#374151')
        .text(`Total visitas: ${metrics.totalVisits}`, { align: 'center' })
        .text(`Tiempo total: ${metrics.totalTime} min`, { align: 'center' })
        .text(`Promedio: ${metrics.avgTime} min`, { align: 'center' });

      doc.moveDown();

      // línea
      doc.moveTo(40, doc.y).lineTo(550, doc.y).strokeColor('#E5E7EB').stroke();

      doc.moveDown();
    };

    //  header primera página
    drawHeader();

    //  header en cada nueva página
    doc.on('pageAdded', () => {
      drawHeader();
    });

    //  contenido
    visits.forEach((v) => {
      doc
        .fontSize(10)
        .fillColor('#111827')
        .text(`${v.user} | ${v.zone}`, { align: 'center' });

      doc
        .fontSize(9)
        .fillColor('#6B7280')
        .text(
          `${new Date(v.entryTime).toLocaleString()} → ${new Date(v.exitTime).toLocaleString()}`,
          { align: 'center' },
        );

      doc
        .fontSize(9)
        .fillColor('#2563EB')
        .text(`Duración: ${v.durationMinutes} min`, { align: 'center' });

      doc.moveDown();

      doc.moveTo(100, doc.y).lineTo(500, doc.y).strokeColor('#F3F4F6').stroke();

      doc.moveDown();
    });

    return doc;
  }

  async getAnalytics({ from, to }: { from: string; to: string }) {
    const user = RequestContext.getUser();

    const events = await this.prisma.zoneEvent.findMany({
      where: {
        createdAt: {
          gte: new Date(from),
          lte: new Date(to),
        },
        zone: {
          companyId: user.companyId,
        },
      },
      include: {
        user: true,
        zone: true,
      },
    });

    const alerts = await this.prisma.alert.findMany({
      where: {
        createdAt: {
          gte: new Date(from),
          lte: new Date(to),
        },
      },
      include: {
        user: true,
      },
    });

    // =====================
    //  ZONAS MÁS VISITADAS
    // =====================
    const zonesMap = {};

    events.forEach((e) => {
      if (e.type !== 'ENTER') return;

      if (!zonesMap[e.zoneId]) {
        zonesMap[e.zoneId] = {
          name: e.zone.name,
          visits: 0,
        };
      }

      zonesMap[e.zoneId].visits++;
    });

    const topZones = Object.values(zonesMap).sort(
      (a: any, b: any) => b.visits - a.visits,
    );

    // =====================
    //  USUARIOS
    // =====================
    const usersMap = {};

    events.forEach((e) => {
      if (!usersMap[e.userId]) {
        usersMap[e.userId] = {
          name: e.user.name,
          visits: 0,
        };
      }

      if (e.type === 'ENTER') {
        usersMap[e.userId].visits++;
      }
    });

    const topUsers = Object.values(usersMap).sort(
      (a: any, b: any) => b.visits - a.visits,
    );

    // =====================
    //  ALERTAS
    // =====================
    const alertSummary = {
      FRAUD: 0,
      INACTIVE: 0,
    };

    alerts.forEach((a) => {
      if (a.type.includes('FRAUD')) alertSummary.FRAUD++;
      if (a.type === 'INACTIVE') alertSummary.INACTIVE++;
    });

    // =====================
    //  USUARIOS SOSPECHOSOS
    // =====================
    const suspiciousUsers = {};

    alerts.forEach((a) => {
      if (!a.type.includes('FRAUD')) return;

      if (!suspiciousUsers[a.userId]) {
        suspiciousUsers[a.userId] = {
          name: a.user.name,
          count: 0,
        };
      }

      suspiciousUsers[a.userId].count++;
    });

    return {
      topZones,
      topUsers,
      alertSummary,
      suspiciousUsers: Object.values(suspiciousUsers),
    };
  }
  async getCompanyDashboard() {
    const user = RequestContext.getUser();

    // ALERTAS
    const alerts = await this.prisma.alert.findMany({
      where: {
        user: {
          companyId: user.companyId,
        },
      },
      include: {
        user: true,
      },
    });

    // ZONAS
    const visits = await this.prisma.zoneEvent.findMany({
      where: {
        zone: {
          companyId: user.companyId,
        },
      },
      include: {
        zone: true,
        user: true,
      },
    });

    // KPIs
    const totalAlerts = alerts.length;

    const fraudAlerts = alerts.filter((a) => a.type.includes('FRAUD')).length;

    const inactiveAlerts = alerts.filter((a) => a.type === 'INACTIVE').length;

    // TOP ZONES
    const zoneMap = {};

    visits.forEach((v) => {
      if (!zoneMap[v.zone.name]) {
        zoneMap[v.zone.name] = 0;
      }

      if (v.type === 'ENTER') {
        zoneMap[v.zone.name]++;
      }
    });

    const topZones = Object.entries(zoneMap)
      .map(([name, visits]) => ({
        name,
        visits,
      }))
      .sort((a: any, b: any) => b.visits - a.visits)
      .slice(0, 5);

    // RISK USERS
    const riskMap = {};

    alerts.forEach((a) => {
      if (!riskMap[a.user.name]) {
        riskMap[a.user.name] = 0;
      }

      if (a.type.includes('FRAUD')) {
        riskMap[a.user.name] += 3;
      }

      if (a.type === 'INACTIVE') {
        riskMap[a.user.name] += 1;
      }
    });

    const suspiciousUsers = Object.entries(riskMap)
      .map(([name, risk]) => ({
        name,
        risk,
      }))
      .sort((a: any, b: any) => b.risk - a.risk);

    const recentAlerts = alerts
      .sort(
        (a, b) =>
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
      )
      .slice(0, 15);

    return {
      fraudUsers: alerts
        .filter((a) => a.type.includes('FRAUD'))
        .map((a) => ({
          name: a.user.name,
          message: a.message,
          createdAt: a.createdAt,
        })),

      inactiveUsers: alerts
        .filter((a) => a.type === 'INACTIVE')
        .map((a) => ({
          name: a.user.name,
          message: a.message,
          createdAt: a.createdAt,
        })),
      timeline: recentAlerts.map((a) => ({
        message: `${a.user.name} — ${a.message}`,
        createdAt: a.createdAt,
      })),

      kpis: {
        totalAlerts,
        fraudAlerts,
        inactiveAlerts,
      },

      topZones,
      suspiciousUsers,
    };
  }

  async getGlobalMetrics() {
    const [
      companies,
      activeCompanies,
      users,
      onlineUsers,
      zones,
      incidentsToday,
      evidencesToday,
    ] = await Promise.all([
      this.prisma.company.count(),

      this.prisma.company.count({
        where: {
          isActive: true,
        },
      }),

      this.prisma.user.count(),

      this.prisma.deviceStatus.count({
        where: {
          isOnline: true,
        },
      }),

      this.prisma.zone.count(),

      this.prisma.incident.count({
        where: {
          createdAt: {
            gte: new Date(new Date().setHours(0, 0, 0, 0)),
          },
        },
      }),

      this.prisma.visitEvidence.count({
        where: {
          createdAt: {
            gte: new Date(new Date().setHours(0, 0, 0, 0)),
          },
        },
      }),
    ]);

    return {
      companies,
      activeCompanies,

      users,
      onlineUsers,

      zones,

      incidentsToday,
      evidencesToday,
    };
  }
}
