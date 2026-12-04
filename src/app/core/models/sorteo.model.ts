export interface Sorteo {
  id: number;
  nombre: string;
  duracion_segundos: number;
  created_at: string;
}

export interface ClienteRuleta {
  id: number;
  sorteo_id: number;
  nombre_completo: string;
}

export interface CrearSorteo {
  nombre: string;
}

export interface ImportarClienteRuleta {
  sorteo_id: number;
  nombre_completo: string;
}

export interface ParticipanteExcel {
  nombre_completo: string;
  documento: string;
  boleta: string;
  comprobante: string;
  estado: string;
}

export interface ResultadoImportacion {
  participantes: ParticipanteExcel[];
  descartados: number;
}