import { Component, OnInit, OnDestroy, ViewEncapsulation } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { jsPDF } from 'jspdf';
import html2canvas from 'html2canvas';
import { ShipmentTallyService } from '../services/shipment-tally.service';

interface PatternRow {
  length: number;
  bundles: number;
  remaining: number;
}

interface SimplifiedData {
  length: number;
  bundles: number;
  remaining: number;
}

interface PatternMeta {
  unit: string;
  pat: string;
  size_pat: string;
  quantOrdered_pat: string;
  propacks: boolean;
  cert: boolean;
  simplify: boolean;
  etiqueta: boolean;
}

interface PatternTotals {
  bundles: number;
  pcs: number;
  lf: number;
  proPacks: number;
}

interface Pattern {
  meta: PatternMeta;
  pxb: number;
  rows: PatternRow[];
  simplified: SimplifiedData;
  totals?: PatternTotals;
}

interface AppState {
  barrote: string;
  millorder: string;
  fechaOrden: string;
  quantOrdered: string;
  customOrdered: string;
  lotNo: string;
  shipTo: string;
  defaultPxb: number;
  barroteEmpaque: string;
  size: string;
  quantOrdered2: string;
  patterns: Pattern[];
}

interface GrandTotals {
  pzs: number;
  lf: number;
  bundles: number;
  proPacks: number;
}

const LENGTHS = [20, 18, 17, 16, 15, 14, 13, 12, 11, 10, 9, 8, 7, 6];
const TALLY_STATE_KEY = 'tally_state_angular';
const TALLY_RECORD_ID_KEY = 'tally_record_id_angular';

@Component({
  selector: 'app-shipment-tally',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './shipment-tally.html',
  styleUrls: ['./shipment-tally.css'],
  encapsulation: ViewEncapsulation.ShadowDom
})
export class ShipmentTallyComponent implements OnInit, OnDestroy {
  fechaNow: string = '';
  state: AppState = {
    barrote: '',
    millorder: '',
    fechaOrden: '',
    quantOrdered: '',
    customOrdered: '',
    lotNo: '',
    shipTo: '',
    defaultPxb: 10,
    barroteEmpaque: '',
    size: '',
    quantOrdered2: '',
    patterns: []
  };
  
  grandTotals: GrandTotals = {
    pzs: 0,
    lf: 0,
    bundles: 0,
    proPacks: 0
  };

  private autosaveInterval: any;
  private currentRecordId: string | null = null;

  constructor(private shipmentTallyService: ShipmentTallyService) { }

  ngOnInit(): void {
    this.fechaNow = new Date().toLocaleString();
    this.loadState();
    
    if (this.state.patterns.length === 0) {
      this.addPattern();
    }
    
    // Start autosave
    this.autosaveInterval = setInterval(() => {
      this.saveState();
    }, 3000);
  }

  ngOnDestroy(): void {
    if (this.autosaveInterval) {
      clearInterval(this.autosaveInterval);
    }
  }

  loadState(): void {
    const raw = localStorage.getItem(TALLY_STATE_KEY);
    this.currentRecordId = localStorage.getItem(TALLY_RECORD_ID_KEY);
    if (!raw) return;
    
    try {
      const savedState = JSON.parse(raw);
      this.state = { ...this.state, ...savedState };
      this.recalculateAll();
    } catch (err) {
      console.error('Error loading state:', err);
    }
  }

  saveState(): void {
    localStorage.setItem(TALLY_STATE_KEY, JSON.stringify(this.state));
    this.recalculateAll();
  }

  addPattern(): void {
    const newPattern: Pattern = {
      meta: {
        unit: '',
        pat: '',
        size_pat: '',
        quantOrdered_pat: '',
        propacks: false,
        cert: false,
        simplify: false,
        etiqueta: false
      },
      pxb: this.state.defaultPxb,
      rows: LENGTHS.map(length => ({
        length,
        bundles: 0,
        remaining: 0
      })),
      simplified: {
        length: 120,
        bundles: 0,
        remaining: 0
      }
    };
    
    this.state.patterns.push(newPattern);
    this.onPatternChange(this.state.patterns.length - 1);
  }

  removePattern(index: number): void {
    if (confirm('¿Eliminar patrón?')) {
      this.state.patterns.splice(index, 1);
      this.saveState();
    }
  }

  duplicatePattern(index: number): void {
    const patternToDuplicate = this.state.patterns[index];
    const duplicatedPattern = JSON.parse(JSON.stringify(patternToDuplicate));
    this.state.patterns.push(duplicatedPattern);
    this.saveState();
  }

  incrementBundles(patternIndex: number, rowIndex?: number): void {
    if (rowIndex !== undefined) {
      this.state.patterns[patternIndex].rows[rowIndex].bundles++;
    } else {
      this.state.patterns[patternIndex].simplified.bundles++;
    }
    this.onPatternChange(patternIndex);
  }

  decrementBundles(patternIndex: number, rowIndex?: number): void {
    if (rowIndex !== undefined) {
      const bundles = this.state.patterns[patternIndex].rows[rowIndex].bundles;
      this.state.patterns[patternIndex].rows[rowIndex].bundles = Math.max(0, bundles - 1);
    } else {
      const bundles = this.state.patterns[patternIndex].simplified.bundles;
      this.state.patterns[patternIndex].simplified.bundles = Math.max(0, bundles - 1);
    }
    this.onPatternChange(patternIndex);
  }

  onPatternChange(patternIndex: number): void {
    const pattern = this.state.patterns[patternIndex];
    const pxb = Math.max(1, pattern.pxb);
    
    let totalPcs = 0;
    let totalLF = 0;
    let totalBundles = 0;
    let totalProPacks = 0;

    if (pattern.meta.simplify) {
      // Simplified mode
      const lenInches = pattern.simplified.length || 0;
      const bundles = pattern.simplified.bundles || 0;
      const remaining = pattern.simplified.remaining || 0;
      
      totalPcs = (bundles * pxb) + remaining;
      totalLF = (lenInches / 12) * totalPcs;
      totalBundles = bundles;
      totalProPacks = pattern.meta.propacks ? (bundles * pxb) : 0;
    } else {
      // Standard mode
      pattern.rows.forEach(row => {
        const bundles = row.bundles || 0;
        const remaining = row.remaining || 0;
        const totalRowPcs = (bundles * pxb) + remaining;
        const rowLF = totalRowPcs * row.length;
        
        totalPcs += totalRowPcs;
        totalLF += rowLF;
        totalBundles += bundles;
        
        if (pattern.meta.propacks) {
          totalProPacks += bundles * pxb;
        }
      });
    }

    pattern.totals = {
      bundles: totalBundles,
      pcs: totalPcs,
      lf: totalLF,
      proPacks: totalProPacks
    };

    this.updateGrandTotals();
  }

  recalculateAll(): void {
    this.state.patterns.forEach((_, index) => {
      this.onPatternChange(index);
    });
  }

  updateGrandTotals(): void {
    let grandPzs = 0;
    let grandLF = 0;
    let grandBundles = 0;
    let grandProPacks = 0;

    this.state.patterns.forEach(pattern => {
      if (pattern.totals) {
        grandPzs += pattern.totals.pcs;
        grandLF += pattern.totals.lf;
        grandBundles += pattern.totals.bundles;
        grandProPacks += pattern.totals.proPacks;
      }
    });

    this.grandTotals = {
      pzs: grandPzs,
      lf: grandLF,
      bundles: grandBundles,
      proPacks: grandProPacks
    };
  }

  generateFileNameBase(): string {
    const millOrder = this.state.millorder.trim().replace(/[^a-zA-Z0-9_-]/g, '_').toUpperCase() || 'SIN_ORDEN';
    const date = this.state.fechaOrden || new Date().toISOString().slice(0, 10);
    return `${millOrder}_${date}`;
  }

  async generatePDF(): Promise<void> {
    try {
      const fileName = this.generateFileNameBase() + '.pdf';
      const summary = this.generateSummaryElement();
      
      // Create a temporary container for PDF generation
      const tempContainer = document.createElement('div');
      tempContainer.style.width = '1100px';
      tempContainer.style.padding = '12px';
      tempContainer.style.background = '#ffffff';
      tempContainer.style.color = '#1a202c';
      tempContainer.appendChild(summary);
      document.body.appendChild(tempContainer);

      const canvas = await html2canvas(tempContainer, {
        scale: 2,
        useCORS: true,
        backgroundColor: '#ffffff'
      });

      document.body.removeChild(tempContainer);

      const imgData = canvas.toDataURL('image/png');
      const pdf = new jsPDF({ unit: 'mm', format: 'letter' });
      const pageW = pdf.internal.pageSize.getWidth();
      const pageH = pdf.internal.pageSize.getHeight();
      const margin = 6;
      const imgW = pageW - margin * 2;
      const imgH = (canvas.height * imgW) / canvas.width;

      if (imgH <= (pageH - margin * 2)) {
        pdf.addImage(imgData, 'PNG', margin, margin, imgW, imgH);
      } else {
        // Multiple pages logic
        const pageCanvasH = Math.floor((canvas.width * (pageH - margin * 2)) / imgW);
        let remaining = canvas.height;
        let offsetY = 0;
        let pageIndex = 0;

        while (remaining > 0) {
          const tmpCanvas = document.createElement('canvas');
          tmpCanvas.width = canvas.width;
          tmpCanvas.height = Math.min(pageCanvasH, remaining);
          const ctx = tmpCanvas.getContext('2d');
          
          if (ctx) {
            ctx.drawImage(canvas, 0, offsetY, canvas.width, tmpCanvas.height, 0, 0, canvas.width, tmpCanvas.height);
            const imgPart = tmpCanvas.toDataURL('image/png');
            
            if (pageIndex === 0) {
              pdf.addImage(imgPart, 'PNG', margin, margin, imgW, (tmpCanvas.height * imgW) / tmpCanvas.width);
            } else {
              pdf.addPage();
              pdf.addImage(imgPart, 'PNG', margin, margin, imgW, (tmpCanvas.height * imgW) / tmpCanvas.width);
            }
          }
          
          remaining -= tmpCanvas.height;
          offsetY += tmpCanvas.height;
          pageIndex++;
        }
      }

      pdf.setProperties({ title: this.generateFileNameBase() });
      pdf.save(fileName);

    } catch (err) {
      alert('Error generando PDF: ' + (err instanceof Error ? err.message : err));
      console.error(err);
    }
  }

  handlePrint(): void {
    const summary = this.generateSummaryElement();
    const printWin = window.open('', '_blank', 'toolbar=0,location=0,menubar=0');
    
    if (printWin) {
      const css = `<style>
        body { font-family: Inter, Segoe UI, Roboto, Arial; padding: 18px; color: #1a202c; font-size: 12px; background: #ffffff; }
        table { width: 100%; border-collapse: collapse; margin-top: 6px; }
        th, td { border: 1px solid #2d3748; padding: 6px; text-align: center; }
        thead th { background: #2d3748; color: #ffffff; font-weight: bold; }
      </style>`;
      
      printWin.document.write(`<html><head><title>${this.esc(this.generateFileNameBase())}</title>${css}</head><body>`);
      printWin.document.body.appendChild(summary);
      printWin.document.write('</body></html>');
      printWin.document.close();
      printWin.focus();
      printWin.print();
    }
  }

  async finalizeOrder(): Promise<void> {
    try {
      this.saveState();

      const saveResult = await this.shipmentTallyService.saveShipmentTally({
        id: this.currentRecordId,
        state: this.state,
        totals: this.grandTotals
      });

      if (!saveResult.success) {
        alert('No se pudo guardar la orden en Supabase: ' + saveResult.error);
        return;
      }

      this.currentRecordId = saveResult.id || null;
      if (this.currentRecordId) {
        localStorage.setItem(TALLY_RECORD_ID_KEY, this.currentRecordId);
      }

      await this.generatePDF();
      
      alert('Orden guardada en Supabase y PDF descargado.');
      
      if (confirm('Descarga completada. Desea borrar esta orden del dispositivo para comenzar una nueva?')) {
        this.newOrder();
      }
    } catch (err) {
      alert('Error al generar o descargar el archivo: ' + (err instanceof Error ? err.message : 'Error desconocido'));
      console.error(err);
    }
  }

  newOrder(): void {
    if (confirm('Seguro que deseas iniciar una nueva orden? Esto borrara todos los datos guardados en este dispositivo.')) {
      localStorage.removeItem(TALLY_STATE_KEY);
      localStorage.removeItem(TALLY_RECORD_ID_KEY);
      location.reload();
    }
  }

  /**
   * Seguridad (anti-inyeccion HTML/XSS): convierte cualquier valor en texto plano antes de
   * insertarlo en el HTML del reporte, para que lo que escriba el usuario nunca se ejecute.
   */
  private esc(valor: unknown): string {
    return String(valor ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  private generateSummaryElement(): HTMLElement {
    const container = document.createElement('div');
    container.style.fontFamily = 'Inter, Segoe UI, Roboto, Arial';
    container.style.color = '#07203A';
    container.style.padding = '14px';
    container.style.background = '#fff';

    // Header
    container.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
        <div style="display:flex;gap:12px;align-items:center">
          <div style="width:86px;height:86px;overflow:hidden;border-radius:10px">
            <svg viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg" style="width:100%;height:100%">
              <path d="M8 40c10-8 20-14 32-16l8 8-4 4 8 4-4 8-12-4-8 8c-6 0-12-4-20-12z" fill="#0b4da0"/>
            </svg>
          </div>
          <div>
            <div style="font-weight:700;color:#0b4da0;font-size:18px">Molduras Halcón S.A. de C.V.</div>
            <div style="font-size:14px;margin-top:2px">Shipment Tally</div>
          </div>
        </div>
        <div style="text-align:right;font-size:12px;color:#374151">
          <div>Generado: ${this.esc(new Date().toLocaleString())}</div>
          <div style="margin-top:6px">Size: ${this.esc(this.state.barrote || '-')} | Mill Order: ${this.esc(this.state.millorder || '-')}</div>
          <div>Date: ${this.esc(this.state.fechaOrden || new Date().toISOString().slice(0, 10))} | Default Piezas/Bulto: ${this.esc(this.state.defaultPxb || '10')}</div>
          <div style="margin-top:4px">Barrote p/Empaque: ${this.esc(this.state.barroteEmpaque || '-')}</div>
          <div style="margin-top:2px">Size (Global): ${this.esc(this.state.size || '-')}</div>
          <div style="margin-top:2px">Quant Ordered (Global): ${this.esc(this.state.quantOrdered2 || '-')}</div>
        </div>
      </div>
      <div style="margin-bottom:8px;font-size:12px;color:#374151">
        <div><strong>Quant Ordered (Encabezado):</strong> ${this.esc(this.state.quantOrdered || '-')}</div>
        <div><strong>Custom Ordered:</strong> ${this.esc(this.state.customOrdered || '-')}</div>
        <div><strong>Lot No:</strong> ${this.esc(this.state.lotNo || '-')}</div>
        <div><strong>Ship To:</strong> ${this.esc(this.state.shipTo || '-')}</div>
      </div>
    `;

    // Patterns
    this.state.patterns.forEach((pattern, idx) => {
      const needsEtiqueta = pattern.meta.etiqueta;
      const etiquetaFlagHtml = needsEtiqueta ? 
        `<span style="color:#92400e; font-weight:700; background:#fef3c7; padding:2px 6px; border-radius:4px; margin-left:12px">REQUIERE ETIQUETA</span>` : '';

      let rowsHtml = '';
      let lengthHeader = 'Length (ft)';

      if (pattern.meta.simplify) {
        lengthHeader = 'Length (in)';
        const lenInches = pattern.simplified.length || 0;
        const bundles = pattern.simplified.bundles || 0;
        const remaining = pattern.simplified.remaining || 0;
        const totalPcs = (bundles * pattern.pxb) + remaining;
        const lf = (lenInches / 12) * totalPcs;

        rowsHtml = `<tr style="background:#ffffff">
          <td style="padding:8px;border:1px solid #2d3748;text-align:center;color:#1a202c">${this.esc(lenInches)} in</td>
          <td style="padding:8px;border:1px solid #2d3748;text-align:center;color:#1a202c">${this.esc(bundles)}</td>
          <td style="padding:8px;border:1px solid #2d3748;text-align:center;color:#1a202c">${this.esc(remaining)}</td>
          <td style="padding:8px;border:1px solid #2d3748;text-align:center;color:#1a202c;font-weight:bold">${this.esc(totalPcs)}</td>
          <td style="padding:8px;border:1px solid #2d3748;text-align:center;color:#1a202c">${this.esc(Number(lf).toFixed(2))}</td>
        </tr>`;
      } else {
        pattern.rows.forEach(row => {
          const bundles = row.bundles || 0;
          const remaining = row.remaining || 0;
          const totalPcs = (bundles * pattern.pxb) + remaining;
          const lf = totalPcs * row.length;

          if (bundles > 0 || remaining > 0) {
            rowsHtml += `<tr style="background:${idx % 2 === 0 ? '#f7fafc' : '#ffffff'}">
              <td style="padding:8px;border:1px solid #2d3748;text-align:center;color:#1a202c">${this.esc(row.length)}</td>
              <td style="padding:8px;border:1px solid #2d3748;text-align:center;color:#1a202c">${this.esc(bundles)}</td>
              <td style="padding:8px;border:1px solid #2d3748;text-align:center;color:#1a202c">${this.esc(remaining)}</td>
              <td style="padding:8px;border:1px solid #2d3748;text-align:center;color:#1a202c;font-weight:bold">${this.esc(totalPcs)}</td>
              <td style="padding:8px;border:1px solid #2d3748;text-align:center;color:#1a202c">${this.esc(Number(lf).toFixed(2))}</td>
            </tr>`;
          }
        });
      }

      if (!rowsHtml) {
        rowsHtml = `<tr><td colspan="5" style="padding:8px;border:1px solid #2d3748;text-align:center;color:#6b7280;background:#f9fafb">No data</td></tr>`;
      }

      const isPro = pattern.meta.propacks;
      const unit = pattern.meta.unit || '-';
      const pat = pattern.meta.pat || '-';
      const sizePat = pattern.meta.size_pat || '-';
      const quantOrderedPat = pattern.meta.quantOrdered_pat || '-';
      const totalPcs = pattern.totals?.pcs || 0;
      const totalLF = pattern.totals?.lf || 0;
      const totalProPacks = pattern.totals?.proPacks || 0;

      container.innerHTML += `
        <div style="margin-top:12px;page-break-inside:avoid;background:#ffffff;padding:8px;border-radius:4px">
          <div style="font-size:13px;margin-bottom:6px;color:#1a202c"><strong>Pattern ${idx + 1}</strong> ${etiquetaFlagHtml} — Unit: ${this.esc(unit)} | Pat: ${this.esc(pat)} | Size: ${this.esc(sizePat)} | Quant Ordered: ${this.esc(quantOrderedPat)}</div>
          <table style="width:100%;border-collapse:collapse;margin-top:4px;background:#ffffff">
            <thead>
              <tr style="background:#2d3748;color:#ffffff">
                <th style="padding:8px;border:1px solid #2d3748;font-weight:bold">${lengthHeader}</th>
                <th style="padding:8px;border:1px solid #2d3748;font-weight:bold">${isPro ? 'ProPacks' : 'Bundles'}</th>
                <th style="padding:8px;border:1px solid #2d3748;font-weight:bold">Remaining Pcs</th>
                <th style="padding:8px;border:1px solid #2d3748;font-weight:bold">Total Pcs</th>
                <th style="padding:8px;border:1px solid #2d3748;font-weight:bold">LF</th>
              </tr>
            </thead>
            <tbody>${rowsHtml}</tbody>
          </table>
          <div style="display:flex;justify-content:flex-end;gap:18px;margin-top:8px;font-weight:700;color:#1a202c;background:#f7fafc;padding:8px;border-radius:4px">
            Total Pcs: ${this.esc(totalPcs)} | Total LF: ${this.esc(Number(totalLF).toFixed(2))} ${isPro ? `| Total ProPacks: ${this.esc(totalProPacks)}` : ''}
          </div>
        </div>
      `;
    });

    // Grand totals
    const anyPro = this.state.patterns.some(p => p.meta.propacks);
    container.innerHTML += `
      <hr style="margin-top:12px">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-top:8px">
        <div style="font-size:12px;color:#374151">Reporte generado automáticamente</div>
        <div style="font-weight:700">
          Grand Total Pcs: ${this.esc(this.grandTotals.pzs)} | Grand Total LF: ${this.esc(Number(this.grandTotals.lf).toFixed(2))}
          ${anyPro ? ` | Grand Total ProPacks: ${this.esc(this.grandTotals.proPacks)}` : ''}
        </div>
      </div>
    `;

    container.innerHTML += `
      <div style="margin-top:18px;display:flex;gap:30px;align-items:center">
        <div style="flex:1;text-align:center;border-top:1px solid #e6eefc;padding-top:6px">Firma encargado de embarque</div>
        <div style="flex:1;text-align:center;border-top:1px solid #e6eefc;padding-top:6px">Firma control calidad</div>
      </div>
    `;

    return container;
  }
}
