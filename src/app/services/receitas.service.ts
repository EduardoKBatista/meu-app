import { Injectable } from '@angular/core';
import { Camera, CameraResultType, CameraSource, Photo } from '@capacitor/camera';
import { Filesystem, Directory } from '@capacitor/filesystem';
import {
  LocalNotifications,
  PermissionStatus
} from '@capacitor/local-notifications';

import { Receita, TipoReceita } from '../models/receita';

@Injectable({
  providedIn: 'root'
})
export class ReceitasService {

  private readonly chave = 'receitas';

  private readonly canalId = 'receitas_v1';

  private inicializado = false;

  // quantos dias antes do vencimento o alerta deve disparar
  private readonly ALERTA_DIAS_ANTES = 3;

  // =====================================================
  // PRAZOS DE VALIDADE POR TIPO
  // =====================================================

  private diasValidadePorTipo(tipo: TipoReceita): number {
    switch (tipo) {
      case 'antibiotico':
        return 10;
      case 'psicotropico':
        return 30;
      case 'farmacia_popular':
        return 180;
      default:
        return 0;
    }
  }

  calcularDataValidade(dataReceita: Date, tipo: TipoReceita): Date {
    const dias = this.diasValidadePorTipo(tipo);
    const data = new Date(dataReceita);
    data.setDate(data.getDate() + dias);
    return data;
  }

  // =====================================================
  // NOTIFICAÇÕES
  // =====================================================

  async inicializarNotificacoes(): Promise<boolean> {
    if (this.inicializado) {
      return true;
    }

    try {
      let permissao: PermissionStatus =
        await LocalNotifications.checkPermissions();

      if (permissao.display !== 'granted') {
        permissao = await LocalNotifications.requestPermissions();
      }

      if (permissao.display !== 'granted') {
        console.error('Permissão de notificações negada (receitas).');
        return false;
      }

      await LocalNotifications.createChannel({
        id: this.canalId,
        name: 'Validade de receitas',
        description: 'Alertas de proximidade do vencimento das receitas',
        importance: 4,
        visibility: 1,
        vibration: true
      });

      // Android 12+
      try {
        const exato = await LocalNotifications.checkExactNotificationSetting();

        if (exato.exact_alarm !== 'granted') {
          await LocalNotifications.changeExactNotificationSetting();
        }
      } catch (erro) {
        console.warn('Não foi possível verificar alarmes exatos (receitas):', erro);
      }

      this.inicializado = true;
      return true;

    } catch (erro) {
      console.error('Erro ao inicializar notificações de receitas:', erro);
      return false;
    }
  }

  private async agendarNotificacaoVencimento(receita: Receita) {
    if (receita.id === undefined) {
      return;
    }

    const dataValidade = new Date(receita.dataValidade);

    const dataAlerta = new Date(dataValidade);
    dataAlerta.setDate(dataAlerta.getDate() - this.ALERTA_DIAS_ANTES);
    dataAlerta.setHours(9, 0, 0, 0);

    // se a data de alerta já passou (ex: prazo curto ou receita cadastrada
    // em cima da hora), não faz sentido agendar uma notificação no passado
    if (dataAlerta.getTime() <= Date.now()) {
      console.warn(
        'Data de alerta já passou, notificação não agendada:',
        receita.nome
      );
      return;
    }

    try {
      await LocalNotifications.schedule({
        notifications: [
          {
            id: receita.id,
            title: '⏰ Receita perto de vencer',
            body:
              `A receita "${receita.nome}" vence em ${this.ALERTA_DIAS_ANTES} ` +
              `dia(s), no dia ${dataValidade.toLocaleDateString('pt-BR')}.`,
            channelId: this.canalId,
            schedule: {
              at: dataAlerta,
              allowWhileIdle: true
            }
          }
        ]
      });

      console.log('Alerta de vencimento agendado para:', dataAlerta);

    } catch (erro) {
      console.error('Erro ao agendar notificação de vencimento:', erro);
    }
  }

  private async cancelarNotificacaoVencimento(receita: Receita) {
    if (receita.id === undefined) {
      return;
    }

    try {
      await LocalNotifications.cancel({
        notifications: [{ id: receita.id }]
      });
    } catch (erro) {
      console.warn('Não foi possível cancelar notificação da receita:', erro);
    }
  }

  // =====================================================
  // CÂMERA
  // =====================================================

  async tirarFoto(): Promise<Photo> {
    return Camera.getPhoto({
      quality: 80,
      allowEditing: false,
      resultType: CameraResultType.Uri,
      source: CameraSource.Camera
    });
  }

  // =====================================================
  // ARMAZENAMENTO DA FOTO (arquivo permanente)
  // =====================================================

  private async salvarFoto(photo: Photo): Promise<string> {
    const base64Data = await this.converterParaBase64(photo);
    const nomeArquivo = `receita_${Date.now()}.jpeg`;

    await Filesystem.writeFile({
      path: nomeArquivo,
      data: base64Data,
      directory: Directory.Data
    });

    return nomeArquivo;
  }

  private async converterParaBase64(photo: Photo): Promise<string> {
    const response = await fetch(photo.webPath!);
    const blob = await response.blob();

    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = reject;
      reader.onload = () => {
        const base64String = reader.result as string;
        resolve(base64String.split(',')[1]);
      };
      reader.readAsDataURL(blob);
    });
  }

  async obterCaminhoFoto(nomeArquivo: string): Promise<string> {
    try {
      const arquivo = await Filesystem.readFile({
        path: nomeArquivo,
        directory: Directory.Data
      });

      return `data:image/jpeg;base64,${arquivo.data}`;

    } catch (erro) {
      console.error('Erro ao carregar foto:', erro);
      return '';
    }
  }

  private async excluirArquivoFoto(nomeArquivo: string) {
    try {
      await Filesystem.deleteFile({
        path: nomeArquivo,
        directory: Directory.Data
      });
    } catch (erro) {
      console.warn('Não foi possível excluir o arquivo da foto:', erro);
    }
  }

  // =====================================================
  // LOCAL STORAGE (metadados)
  // =====================================================

  listar(): Receita[] {
    const dados = localStorage.getItem(this.chave);

    if (!dados) {
      return [];
    }

    try {
      return JSON.parse(dados);
    } catch (erro) {
      console.error('Erro ao ler receitas:', erro);
      return [];
    }
  }

  private salvarLista(receitas: Receita[]) {
    const paraSalvar = receitas.map(r => ({
      id: r.id,
      nome: r.nome,
      tipo: r.tipo,
      dataReceita: r.dataReceita,
      dataCriacao: r.dataCriacao,
      dataValidade: r.dataValidade,
      fotoNomeArquivo: r.fotoNomeArquivo
    }));

    localStorage.setItem(this.chave, JSON.stringify(paraSalvar));
  }

  // =====================================================
  // ADICIONAR
  // =====================================================

  async adicionar(
    nome: string,
    tipo: TipoReceita,
    dataReceita: Date,
    photo: Photo
  ): Promise<void> {

    const nomeArquivo = await this.salvarFoto(photo);

    const dataValidade = this.calcularDataValidade(dataReceita, tipo);

    const nova: Receita = {
      // timestamp em segundos: cabe dentro do limite de 32 bits
      // exigido pelo plugin de notificações nativas
      id: Math.floor(Date.now() / 1000),
      nome,
      tipo,
      dataReceita: dataReceita.toISOString(),
      dataCriacao: new Date().toISOString(),
      dataValidade: dataValidade.toISOString(),
      fotoNomeArquivo: nomeArquivo
    };

    const receitas = this.listar();
    receitas.push(nova);
    this.salvarLista(receitas);

    await this.agendarNotificacaoVencimento(nova);
  }

  // =====================================================
  // EXCLUIR
  // =====================================================

  async excluir(id: number) {
    const receitas = this.listar();
    const receita = receitas.find(r => r.id === id);

    if (receita) {
      await this.excluirArquivoFoto(receita.fotoNomeArquivo);
      await this.cancelarNotificacaoVencimento(receita);
    }

    this.salvarLista(receitas.filter(r => r.id !== id));
  }

  // =====================================================
  // STATUS DE VALIDADE
  // =====================================================

  estaVencida(receita: Receita): boolean {
    return new Date(receita.dataValidade).getTime() < Date.now();
  }

  diasRestantes(receita: Receita): number {
    const diff = new Date(receita.dataValidade).getTime() - Date.now();
    return Math.ceil(diff / (1000 * 60 * 60 * 24));
  }
}