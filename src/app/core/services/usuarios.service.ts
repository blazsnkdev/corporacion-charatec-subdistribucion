import { inject, Injectable } from '@angular/core';

import { SupabaseService } from './supabase.service';

import {
    Usuario,
    CrearUsuarioInput,
    EditarUsuarioInput,
    CredencialesUsuario,
    UsuarioCreado
} from '../models/usuario.model';


@Injectable({
    providedIn: 'root'
})
export class UsuariosService {

    private readonly c =
        inject(SupabaseService).client;

private readonly funcion =
    'rapid-api';


    // ==========================================
    // EJECUTAR EDGE FUNCTION
    // ==========================================

    private async ejecutar<T>(
        body: Record<string, unknown>
    ): Promise<T> {

        const { data, error } =
            await this.c.functions.invoke<T>(
                this.funcion,
                { body }
            );

        if (error) {

            let mensaje =
                error.message ||
                'No se pudo completar la operación.';

            const contexto = (
                error as { context?: Response }
            ).context;

            if (contexto instanceof Response) {

                try {

                    const respuesta =
                        await contexto.clone().json();

                    if (respuesta?.error) {

                        mensaje = String(respuesta.error);

                    }

                } catch {
                    // CONSERVAR MENSAJE ORIGINAL
                }

            }

            throw new Error(mensaje);

        }

        if (!data) {

            throw new Error(
                'No se recibió respuesta del servidor.'
            );

        }

        const respuesta = data as {
            success?: boolean;
            error?: string;
        };

        if (respuesta.success !== true) {

            throw new Error(
                respuesta.error ||
                'No se pudo completar la operación.'
            );

        }

        return data;

    }


    // ==========================================
    // LISTAR USUARIOS
    // ==========================================

    async listar(): Promise<Usuario[]> {

        const respuesta = await this.ejecutar<{
            success: boolean;
            usuarios: Usuario[];
        }>({

            accion: 'listar'

        });

        return respuesta.usuarios ?? [];

    }


    // ==========================================
    // CREAR USUARIO
    // ==========================================

    async crear(
        usuario: CrearUsuarioInput
    ): Promise<UsuarioCreado> {

        return this.ejecutar<UsuarioCreado>({

            accion: 'crear',

            ruc: usuario.ruc.trim(),

            company: usuario.company.trim(),

            email: usuario.email
                .trim()
                .toLowerCase(),

            phone:
                usuario.phone?.trim() || null

        });

    }


    // ==========================================
    // EDITAR USUARIO
    // ==========================================

    async editar(
        id: string,
        usuario: EditarUsuarioInput
    ): Promise<void> {

        await this.ejecutar({

            accion: 'editar',

            id,

            ruc: usuario.ruc.trim(),

            company: usuario.company.trim(),

            phone:
                usuario.phone?.trim() || null

        });

    }


    // ==========================================
    // BLOQUEAR USUARIO
    // ==========================================

    async bloquear(id: string): Promise<void> {

        await this.ejecutar({

            accion: 'bloquear',

            id

        });

    }


    // ==========================================
    // ACTIVAR USUARIO
    // ==========================================

    async activar(id: string): Promise<void> {

        await this.ejecutar({

            accion: 'activar',

            id

        });

    }


    // ==========================================
    // GENERAR NUEVA CONTRASEÑA
    // ==========================================

    async regenerarPassword(
        id: string
    ): Promise<CredencialesUsuario> {

        const respuesta =
            await this.ejecutar<{
                success: boolean;
                email: string;
                password: string;
            }>({

                accion: 'regenerar_password',

                id

            });

        return {

            email: respuesta.email,

            password: respuesta.password

        };

    }

}