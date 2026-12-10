export type UsuarioStatus =
    | 'pending'
    | 'approved'
    | 'blocked';

export interface Usuario {

    id: string;

    ruc: string;

    company: string;

    email: string;

    phone: string | null;

    status: UsuarioStatus;

    created_at?: string | null;

}

export interface CrearUsuarioInput {

    ruc: string;

    company: string;

    email: string;

    phone: string | null;

}

export interface EditarUsuarioInput {

    ruc: string;

    company: string;

    phone: string | null;

}

export interface CredencialesUsuario {

    email: string;

    password: string;

}

export interface UsuarioCreado {

    success: boolean;

    usuario: Usuario;

    password: string;

}