import { Component, OnInit } from '@angular/core';
import { IonApp, IonRouterOutlet } from '@ionic/angular/standalone';
import { EdgeToEdge } from '@capawesome/capacitor-android-edge-to-edge-support';


import { MenuComponent } from './menu/menu.component'; 

@Component({
  selector: 'app-root',
  templateUrl: 'app.component.html',
  styleUrls: ['app.component.scss'],
  standalone: true,
  imports: [IonApp, IonRouterOutlet, MenuComponent] 
})
export class AppComponent implements OnInit {

  constructor() {}

  async ngOnInit() {
    try {
      await EdgeToEdge.setBackgroundColor({ color: '#0f2a4a' });
    } catch (erro) {
      console.warn('Não foi possível ajustar as barras do sistema:', erro);
    }
  }
}