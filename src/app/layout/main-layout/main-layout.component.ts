import { Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { HeaderComponent } from '../header/header.component';
import { FooterComponent } from '../footer/footer.component';
import {
  WhatsappChatComponent
} from '../../shared/component/whatsapp-chat/whatsapp-chat.component';

import { BrandsCarouselComponent } from
  '../../shared/component/brands-carousel/brands-carousel.component';


@Component({
  selector: 'app-main-layout',
  standalone: true,
  imports: [
    RouterOutlet,
    HeaderComponent,
    FooterComponent,
    WhatsappChatComponent,
    BrandsCarouselComponent
  ],
  templateUrl: './main-layout.component.html',
  styleUrl: './main-layout.component.css'
})
export class MainLayoutComponent {
  
}
