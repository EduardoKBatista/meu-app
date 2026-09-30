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
  private readonly chaveDiasAntecedencia = 'receitas_dias_antecedencia';

  private readonly canalId = 'receitas_v1';

  private inicializado = false;

  // ⚠️ MODO DE TESTE: prazos em MINUTOS em vez de DIAS.
  // Voltar para "false" antes de lançar o app de verdade.
  private readonly MODO_TESTE = false;

  private readonly ALERTA_MINUTOS_TESTE = 2;

  // opções que o usuário pode escolher na tela
  readonly OPCOES_ANTECEDENCIA = [3, 5, 10];

  private readonly PADRAO_DIAS_ANTECEDENCIA = 3;

  // =====================================================
  // PREFERÊNCIA: DIAS DE ANTECEDÊNCIA DO ALERTA
  // =====================================================

  obterDiasAntecedencia(): number {
    const valor = localStorage.getItem(this.chaveDiasAntecedencia);

    if (!valor) {
      return this.PADRAO_DIAS_ANTECEDENCIA;
    }

    const numero = parseInt(valor, 10);
    return Number.isNaN(numero) ? this.PADRAO_DIAS_ANTECEDENCIA : numero;
  }

  async definirDiasAntecedencia(dias: number): Promise<void> {
    localStorage.setItem(this.chaveDiasAntecedencia, String(dias));

    // reagenda todas as notificações já existentes com a nova antecedência
    await this.reagendarTodasNotificacoes();
  }

  private async reagendarTodasNotificacoes() {
    const receitas = this.listar();

    for (const receita of receitas) {
      await this.cancelarNotificacaoVencimento(receita);

      // só reagenda receitas ainda não vencidas
      if (!this.estaVencida(receita)) {
        await this.agendarNotificacaoVencimento(receita);
      }
    }
  }

  // =====================================================
  // PRAZOS DE VALIDADE POR TIPO
  // =====================================================

  private diasValidadePorTipo(tipo: TipoReceita): number {
    if (this.MODO_TESTE) {
      switch (tipo) {
        case 'antibiotico':
          return 5;
        case 'psicotropico':
          return 10;
        case 'farmacia_popular':
          return 15;
        default:
          return 0;
      }
    }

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

  calcularDataValidade(dataBase: Date, tipo: TipoReceita): Date {
    const quantidade = this.diasValidadePorTipo(tipo);
    const data = new Date(dataBase);

    if (this.MODO_TESTE) {
      data.setMinutes(data.getMinutes() + quantidade);
    } else {
      data.setDate(data.getDate() + quantidade);
    }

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

    if (this.MODO_TESTE) {
      dataAlerta.setMinutes(dataAlerta.getMinutes() - this.ALERTA_MINUTOS_TESTE);
    } else {
      const diasAntecedencia = this.obterDiasAntecedencia();
      dataAlerta.setDate(dataAlerta.getDate() - diasAntecedencia);
      dataAlerta.setHours(9, 0, 0, 0);
    }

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
              `A receita "${receita.nome}" vence em breve, ` +
              `no dia ${dataValidade.toLocaleDateString('pt-BR')} às ` +
              `${dataValidade.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}.`,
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
  // ARMAZENAMENTO DA FOTO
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

    const dataBaseCalculo = this.MODO_TESTE ? new Date() : dataReceita;
    const dataValidade = this.calcularDataValidade(dataBaseCalculo, tipo);

    const nova: Receita = {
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
  // ATUALIZAR
  // =====================================================

  async atualizar(
    receitaOriginal: Receita,
    nome: string,
    tipo: TipoReceita,
    dataReceita: Date
  ): Promise<void> {

    await this.cancelarNotificacaoVencimento(receitaOriginal);

    const dataBaseCalculo = this.MODO_TESTE ? new Date() : dataReceita;
    const dataValidade = this.calcularDataValidade(dataBaseCalculo, tipo);

    const receitas = this.listar();
    const index = receitas.findIndex(r => r.id === receitaOriginal.id);

    if (index === -1) {
      return;
    }

    const atualizada: Receita = {
      ...receitas[index],
      nome,
      tipo,
      dataReceita: dataReceita.toISOString(),
      dataValidade: dataValidade.toISOString()
    };

    receitas[index] = atualizada;
    this.salvarLista(receitas);

    await this.agendarNotificacaoVencimento(atualizada);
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