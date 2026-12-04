
import { Injectable, inject } from '@angular/core';

import { SupabaseService } from './supabase.service';

import {
  Sorteo,
  ClienteRuleta,
  CrearSorteo,
  ImportarClienteRuleta
} from '../models/sorteo.model';

@Injectable({
  providedIn: 'root'
})
export class SorteosService {

  private readonly supabase = inject(SupabaseService);

  private get db() {
    return this.supabase.client;
  }


  // ==========================================
  // LISTAR SORTEOS
  // ==========================================

  async listarSorteos(): Promise<Sorteo[]> {

    const { data, error } = await this.db
      .from('sorteos')
      .select('*')
      .order('id', { ascending: false });

    if (error) throw error;

    return data ?? [];

  }


  // ==========================================
  // CREAR SORTEO
  // ==========================================

  async crearSorteo(
    datos: CrearSorteo
  ): Promise<Sorteo> {

    const nombre = datos.nombre.trim();

    if (!nombre) {
      throw new Error('Ingrese el nombre del sorteo.');
    }

    const { data, error } = await this.db
      .from('sorteos')
      .insert({
        nombre,
        duracion_segundos: 20
      })
      .select()
      .single();

    if (error) throw error;

    return data;

  }


  // ==========================================
  // OBTENER SORTEO POR ID
  // ==========================================

  async obtenerSorteo(
    id: number
  ): Promise<Sorteo> {

    const { data, error } = await this.db
      .from('sorteos')
      .select('*')
      .eq('id', id)
      .single();

    if (error) throw error;

    return data;

  }


  // ==========================================
  // ACTUALIZAR NOMBRE DEL SORTEO
  // ==========================================

  async actualizarNombre(
    id: number,
    nombre: string
  ): Promise<void> {

    nombre = nombre.trim();

    if (!nombre) {
      throw new Error('El nombre no puede estar vacío.');
    }

    const { error } = await this.db
      .from('sorteos')
      .update({ nombre })
      .eq('id', id);

    if (error) throw error;

  }


  // ==========================================
  // ACTUALIZAR DURACION
  // ==========================================

  async actualizarDuracion(
    id: number,
    segundos: number
  ): Promise<void> {

    if (
      !Number.isInteger(segundos) ||
      segundos <= 0
    ) {
      throw new Error('La duración debe ser válida.');
    }

    const { error } = await this.db
      .from('sorteos')
      .update({
        duracion_segundos: segundos
      })
      .eq('id', id);

    if (error) throw error;

  }


  // ==========================================
  // ELIMINAR SORTEO
  // ==========================================

  async eliminarSorteo(
    id: number
  ): Promise<void> {

    const { error } = await this.db
      .from('sorteos')
      .delete()
      .eq('id', id);

    if (error) throw error;

  }


  // ==========================================
  // LISTAR PARTICIPANTES DEL ULTIMO AL PRIMERO
  // ==========================================

  async listarParticipantes(
    sorteoId: number
  ): Promise<ClienteRuleta[]> {

    const participantes: ClienteRuleta[] = [];

    const limite = 500;

    let inicio = 0;

    while (true) {

      const { data, error } = await this.db
        .from('clientes_ruleta')
        .select('*')
        .eq('sorteo_id', sorteoId)
        .order('id', { ascending: false })
        .range(inicio, inicio + limite - 1);

      if (error) throw error;

      const registros = data ?? [];

      participantes.push(...registros);

      if (registros.length < limite) {
        break;
      }

      inicio += limite;

    }

    return participantes;

  }


  // ==========================================
  // CONTAR PARTICIPANTES
  // ==========================================

  async contarParticipantes(
    sorteoId: number
  ): Promise<number> {

    const { count, error } = await this.db
      .from('clientes_ruleta')
      .select('id', {
        count: 'exact',
        head: true
      })
      .eq('sorteo_id', sorteoId);

    if (error) throw error;

    return count ?? 0;

  }


  // ==========================================
  // IMPORTAR PARTICIPANTES VALIDADOS
  // ==========================================

  async importarParticipantes(
    sorteoId: number,
    nombres: string[]
  ): Promise<void> {

    const registros: ImportarClienteRuleta[] = nombres
      .map(nombre => nombre.trim())
      .filter(nombre => nombre.length > 0)
      .map(nombre => ({
        sorteo_id: sorteoId,
        nombre_completo: nombre
      }));

    if (!registros.length) {

      throw new Error(
        'No existen participantes válidos para importar.'
      );

    }

    const { error } = await this.db.rpc(
      'reemplazar_clientes_ruleta',
      {
        p_sorteo_id: sorteoId,
        p_nombres: registros.map(
          item => item.nombre_completo
        )
      }
    );

    if (error) throw error;

  }


  // ==========================================
  // ELIMINAR UN PARTICIPANTE
  // ==========================================

  async eliminarParticipante(
    sorteoId: number,
    participanteId: number
  ): Promise<void> {

    const { error } = await this.db
      .from('clientes_ruleta')
      .delete()
      .eq('id', participanteId)
      .eq('sorteo_id', sorteoId);

    if (error) throw error;

  }


  // ==========================================
  // LIMPIAR PARTICIPANTES DEL SORTEO
  // ==========================================

  async limpiarParticipantes(
    sorteoId: number
  ): Promise<void> {

    const { error } = await this.db
      .from('clientes_ruleta')
      .delete()
      .eq('sorteo_id', sorteoId);

    if (error) throw error;

  }

}