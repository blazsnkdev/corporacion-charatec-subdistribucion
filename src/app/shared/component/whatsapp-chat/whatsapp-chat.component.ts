import {
  Component,
  signal,
  HostListener
} from '@angular/core';


interface AsesorWhatsApp {

  id: number;
  nombre: string;
  cargo: string;
  telefono: string;
  horario: string;
  imagen: string;
  mensaje: string;

}

@Component({
  selector: 'app-whatsapp-chat',
  standalone: true,
  imports: [],
  templateUrl: './whatsapp-chat.component.html',
  styleUrl: './whatsapp-chat.component.css'
})
export class WhatsappChatComponent {

  readonly abierto = signal(false);

  readonly asesores: AsesorWhatsApp[] = [

    {
      id: 1,
      nombre: 'ROY',
      cargo: 'Atención al Cliente',
      telefono: '51943771361',
      horario: '09:00 am - 7:00 pm',
      imagen: '/asesores/roy.webp',
      mensaje: 'Hola, quisiera recibir información sobre los productos de Corporación Charatec.'
    },

    {
      id: 2,
      nombre: 'YONIE',
      cargo: 'Atención al Cliente',
      telefono: '51964142745',
      horario: '09:00 am - 9:00 pm',
      imagen: '/asesores/yonie.webp',
      mensaje: 'Hola, quisiera realizar una consulta comercial.'
    },

    {
      id: 3,
      nombre: 'SOPORTE',
      cargo: 'Atención al Cliente',
      telefono: '51943771361',
      horario: '09:00 am - 7:00 pm',
      imagen: '/asesores/soporte.webp',
      mensaje: 'Hola, necesito asistencia de soporte técnico.'
    }

  ];

  alternarPanel(): void {

    this.abierto.update(valor => !valor);

  }


  cerrarPanel(): void {

    this.abierto.set(false);

  }


  @HostListener('document:keydown.escape')
  cerrarConEscape(): void {

    this.cerrarPanel();

  }


  // ==========================================
  // VALIDAR TELEFONO
  // ==========================================

  telefonoValido(asesor: AsesorWhatsApp): boolean {

    return /^519\d{8}$/.test(asesor.telefono);

  }


  // ==========================================
  // GENERAR ENLACE WHATSAPP
  // ==========================================

  enlaceWhatsApp(asesor: AsesorWhatsApp): string {

    const mensaje =
      encodeURIComponent(asesor.mensaje);

    return `https://wa.me/${asesor.telefono}?text=${mensaje}`;

  }


  // ==========================================
  // OCULTAR IMAGEN SI NO EXISTE
  // ==========================================

  ocultarImagen(event: Event): void {

    const imagen =
      event.target as HTMLImageElement;

    imagen.style.display = 'none';

  }

}
