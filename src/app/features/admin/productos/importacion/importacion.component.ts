import { Component, EventEmitter, Input, Output, inject, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Workbook, Cell } from 'exceljs';
import { ProductosService, PrecioExportado, CambioPrecio } from '../../../../core/services/productos.service';
import { AuthService } from '../../../../core/services/auth.service';
import { PopupService } from '../../../../core/services/popup.service';
import { Product } from '../../../../core/models/product.model';
import { calcularPrecioVenta, IGV } from '../../../../shared/utils/price.utils';
const HEADERS = ['ID','ARTICULO','PART NUMBER','MODO','MONEDA','COMPRA USD SIN IGV','GANANCIA %','PRECIO MANUAL IGV','VENTA USD IGV','VENTA PEN IGV','VERSION','TIPO DE CAMBIO'];
interface Vista { cambio: CambioPrecio; nombre: string; pn: string; antes: number; usd: number; pen: number; }
@Component({selector:'app-importacion',standalone:true,imports:[CommonModule],templateUrl:'./importacion.component.html',styleUrl:'./importacion.component.css'})
export class ImportacionComponent {
  @Input({required:true}) productos: Product[] = []; // Mantiene compatibilidad con el padre.
  @Input({required:true}) rate = 0;
  @Output() cerrar = new EventEmitter<void>();
  @Output() importado = new EventEmitter<void>();
  private readonly service = inject(ProductosService);
  private readonly auth = inject(AuthService);
  private readonly popup = inject(PopupService);
  readonly busy = signal(false);
  readonly filas = signal<Vista[]>([]);
  readonly errores = signal<string[]>([]);
  readonly iguales = signal(0);
  readonly archivo = signal('');
  readonly pagina = signal(1);
  readonly paginas = computed(()=>Math.max(1,Math.ceil(this.filas().length/10)));
  readonly visibles = computed(()=>this.filas().slice((this.pagina()-1)*10,this.pagina()*10));
  anterior():void { if(this.pagina()>1) this.pagina.update(p=>p-1); }
  siguiente():void { if(this.pagina()<this.paginas()) this.pagina.update(p=>p+1); }
  private validar():void { if(!this.auth.admin()) throw new Error('No autorizado.'); if(!Number.isFinite(this.rate)||this.rate<=0) throw new Error('Tipo de cambio inválido.'); }
  private red(n:number):number {return Math.round((n+Number.EPSILON)*100)/100;}
  private usd(p:PrecioExportado):number {return p.currency==='USD'?p.price*(1+IGV):p.price/this.rate;}
  private manual(p:PrecioExportado):number {return this.red(p.currency==='USD'?p.price*(1+IGV):p.price);}
  private texto(c:Cell):string {return c.value===null||c.value===undefined?'':String(c.value).trim();}
  private numero(c:Cell):number {const v=c.value; return typeof v==='number'?v:typeof v==='string'&&/^\d+(\.\d+)?$/.test(v.trim())?Number(v):NaN;}
  private valido(n:number,min:number,max:number):boolean {return Number.isFinite(n)&&n>=min&&n<=max&&Math.abs(n-this.red(n))<1e-8;}
  async plantilla():Promise<void> {
    if(this.busy()) return; this.busy.set(true);
    try {
      this.validar(); const productos=await this.service.exportarPrecios();
      if(!productos.length) throw new Error('No hay productos.');
      const wb=new Workbook(); const ws=wb.addWorksheet('Precios'); ws.addRow(HEADERS);
      ws.views=[{state:'frozen',ySplit:1}];
      [12,48,24,20,14,25,16,24,22,22,25,18].forEach((w,i)=>ws.getColumn(i+1).width=w);
      ws.getColumn(3).numFmt='@'; ws.getColumn(11).hidden=true;
      ws.getRow(1).height=32; ws.getRow(1).eachCell(c=>{c.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF003BFF'}};c.font={bold:true,color:{argb:'FFFFFFFF'}};c.alignment={wrapText:true,vertical:'middle'};});
      ws.getCell('G1').note='Escribe 5 para 5%. No uses formato porcentaje.';
      ws.getCell('H1').note='Solo para MANUAL. Importe final con IGV en la moneda de la columna E.';
      for(const p of productos){
        const auto=p.modo==='AUTOMATICO'; const r=ws.addRow([p.id,p.name,p.part_number,p.modo,p.currency,auto?p.purchase_cost:null,auto?p.profit_percentage:null,auto?null:this.manual(p),null,null,p.snapshot,this.rate]);
        const i=r.number;
        const base=`ROUND(F${i}*(1+G${i}/100),2)*1.18`;
        r.getCell(9).value={formula:`IF(D${i}="AUTOMATICO",ROUND(${base},2),ROUND(IF(E${i}="USD",H${i},H${i}/L${i}),2))`,result:this.red(this.usd(p))};
        r.getCell(10).value={formula:`IF(D${i}="AUTOMATICO",ROUND(${base}*L${i},2),ROUND(IF(E${i}="USD",H${i}*L${i},H${i}),2))`,result:this.red(this.usd(p)*this.rate)};
        for(const j of [6,7,8,9,10]) r.getCell(j).numFmt='0.00';
// ==========================================
// RESALTAR CELDAS EDITABLES EN AMARILLO
// ==========================================

for (const j of [1,2,3,4,5,6,7,8,9,10,11,12]) {

  const editable = auto
    ? [6,7].includes(j)
    : j === 8;

  r.getCell(j).fill = {

    type: 'pattern',

    pattern: 'solid',

    fgColor: {

      argb: editable
        ? 'FFFFFF00'
        : ([9,10].includes(j)
          ? 'FFEAF0FF'
          : 'FFF1F5F9')

    }

  };

}      }
      ws.autoFilter='A1:L1'; wb.calcProperties.fullCalcOnLoad=true;
      const buf=await wb.xlsx.writeBuffer(); const url=URL.createObjectURL(new Blob([new Uint8Array(buf)],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));
      const a=document.createElement('a');a.href=url;a.download='actualizacion_precios.xlsx';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
    }catch(e){await this.popup.error('Error',(e as {message?:string})?.message||'No se pudo exportar.');}finally{this.busy.set(false);}
  }
  async leer(event:Event):Promise<void>{
    const input=event.target as HTMLInputElement;const file=input.files?.[0];input.value='';if(!file||this.busy())return;
    this.busy.set(true);this.filas.set([]);this.errores.set([]);this.iguales.set(0);this.pagina.set(1);this.archivo.set(file.name);
    try{
      this.validar();if(!file.name.toLowerCase().endsWith('.xlsx')||file.size>10*1024*1024)throw new Error('Selecciona un .xlsx de hasta 10 MB.');
      const wb=new Workbook();await wb.xlsx.load(await file.arrayBuffer());const ws=wb.getWorksheet('Precios');if(!ws||ws.rowCount>10001)throw new Error('Usa el Excel exportado desde el sistema.');
      HEADERS.forEach((h,i)=>{if(this.texto(ws.getRow(1).getCell(i+1))!==h)throw new Error('Encabezado incorrecto: '+h);});
      const actuales=new Map((await this.service.exportarPrecios()).map(p=>[p.id,p]));
      const vistos=new Set<number>();const errores:string[]=[];const cambios:Vista[]=[];let iguales=0;
      ws.eachRow((r,i)=>{
        if(i===1)return;const c=(n:number)=>r.getCell(n);
        if([1,2,3,4,5,6,7,8,11,12].every(n=>this.texto(c(n))===''))return;
        const id=this.numero(c(1));const p=actuales.get(id);const err:string[]=[];
        if(!Number.isSafeInteger(id)||id<=0||!p){errores.push(`Fila ${i}: ID inexistente o inválido.`);return;}
        if(vistos.has(id))err.push('ID duplicado');vistos.add(id);
        if(this.texto(c(2))!==p.name.trim()||this.texto(c(3))!==p.part_number.trim()||this.texto(c(4))!==p.modo||this.texto(c(5))!==p.currency)err.push('Identificación, modo o moneda modificados');
        if(this.texto(c(11))!==p.snapshot||this.numero(c(12))!==this.rate)err.push('Datos o tipo de cambio desactualizados; vuelve a exportar');
        const auto=p.modo==='AUTOMATICO';const costo=auto?this.numero(c(6)):null;let ganancia=auto?this.numero(c(7)):null;const manual=auto?null:this.numero(c(8));
        if(ganancia!==null&&(c(7).numFmt||'').includes('%'))ganancia=this.red(ganancia*100);
        if(auto){if(p.currency!=='USD'||!this.valido(costo!,0.01,999999999999.99)||!this.valido(ganancia!,0,999999.99)||this.texto(c(8))!=='')err.push('Costo o ganancia inválidos, o precio manual no vacío');}
        else if(!this.valido(manual!,0,999999999999.99)||this.texto(c(6))!==''||this.texto(c(7))!=='')err.push('Precio manual inválido o costos no vacíos');
        if(err.length){errores.push(`Fila ${i}: ${err.join('; ')}`);return;}
        if(auto?costo===p.purchase_cost&&ganancia===p.profit_percentage:manual===this.manual(p)){iguales++;return;}
        const usd=auto?calcularPrecioVenta(costo!,ganancia!)*(1+IGV):p.currency==='USD'?manual!:manual!/this.rate;
        cambios.push({cambio:{id,modo:p.modo,currency:p.currency,purchase_cost:costo,profit_percentage:ganancia,manual,snapshot:p.snapshot},nombre:p.name,pn:p.part_number,antes:this.usd(p),usd,pen:usd*this.rate});
      });
      if(cambios.length>1000)errores.push('Máximo 1000 modificaciones por operación.');
      if(!vistos.size)errores.push('No hay productos en el archivo.');
      this.filas.set(cambios);this.errores.set(errores);this.iguales.set(iguales);
    }catch(e){this.errores.set([(e as {message?:string})?.message||'No se pudo leer.']);}finally{this.busy.set(false);}
  }
  async confirmar():Promise<void>{
    if(this.busy()||!this.auth.admin()||this.errores().length||!this.filas().length)return;
    this.busy.set(true);
    try{this.validar();const ok=await this.popup.confirm('Actualizar precios',`Se modificarán ${this.filas().length} productos existentes. ¿Continuar?`,'Actualizar');if(!ok)return;
      const n=await this.service.actualizarPrecios(this.filas().map(x=>x.cambio),this.rate);
      await this.popup.success('Precios actualizados',`${n} productos modificados.`);this.importado.emit();
    }catch(e){await this.popup.error('Error',(e as {message?:string})?.message||'No se pudo actualizar.');}finally{this.busy.set(false);}
  }
}
