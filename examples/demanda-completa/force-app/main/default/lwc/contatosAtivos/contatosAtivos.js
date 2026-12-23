import { LightningElement, api, wire } from 'lwc';
import { refreshApex } from '@salesforce/apex';
import LightningConfirm from 'lightning/confirm';
import { ShowToastEvent } from 'lightning/platformShowToastEvent';
import { notifyRecordUpdateAvailable } from 'lightning/uiRecordApi';
import getContatosAtivos from '@salesforce/apex/ContatosAtivosController.getContatosAtivos';
import inativarContato from '@salesforce/apex/ContatosAtivosController.inativarContato';
import labelTitulo from '@salesforce/label/c.ContatosAtivos_Titulo';
import labelColunaNome from '@salesforce/label/c.ContatosAtivos_ColunaNome';
import labelColunaCargo from '@salesforce/label/c.ContatosAtivos_ColunaCargo';
import labelColunaEmail from '@salesforce/label/c.ContatosAtivos_ColunaEmail';
import labelColunaAcao from '@salesforce/label/c.ContatosAtivos_ColunaAcao';
import labelBotaoInativar from '@salesforce/label/c.ContatosAtivos_BotaoInativar';
import labelBotaoInativarContato from '@salesforce/label/c.ContatosAtivos_BotaoInativarContato';
import labelConfirmacaoTitulo from '@salesforce/label/c.ContatosAtivos_ConfirmacaoTitulo';
import labelConfirmacaoMensagem from '@salesforce/label/c.ContatosAtivos_ConfirmacaoMensagem';
import labelSucesso from '@salesforce/label/c.ContatosAtivos_Sucesso';
import labelErroTitulo from '@salesforce/label/c.ContatosAtivos_ErroTitulo';
import labelErroGravacao from '@salesforce/label/c.ContatosAtivos_ErroGravacao';
import labelErroLeitura from '@salesforce/label/c.ContatosAtivos_ErroLeitura';
import labelCarregando from '@salesforce/label/c.ContatosAtivos_Carregando';
import labelListaVazia from '@salesforce/label/c.ContatosAtivos_ListaVazia';
import labelPaginaAnterior from '@salesforce/label/c.ContatosAtivos_PaginaAnterior';
import labelProximaPagina from '@salesforce/label/c.ContatosAtivos_ProximaPagina';
import labelPaginaInfo from '@salesforce/label/c.ContatosAtivos_PaginaInfo';
import labelLimiteExcedido from '@salesforce/label/c.ContatosAtivos_LimiteExcedido';

const TAMANHO_PAGINA = 50;
const ACAO_INATIVAR = 'inativar';

const COLUNAS_LEITURA = [
    { label: labelColunaNome, fieldName: 'nome', type: 'text' },
    { label: labelColunaCargo, fieldName: 'cargo', type: 'text' },
    { label: labelColunaEmail, fieldName: 'email', type: 'email' }
];

const COLUNAS_COM_ACAO = [
    ...COLUNAS_LEITURA,
    {
        label: labelColunaAcao,
        type: 'button',
        fixedWidth: 130,
        hideDefaultActions: true,
        typeAttributes: {
            label: labelBotaoInativar,
            name: ACAO_INATIVAR,
            title: { fieldName: 'tituloBotao' }
        }
    }
];

// A função no replace evita que "$" em um nome seja lido como padrão de substituição.
const formatar = (texto, ...valores) =>
    texto.replace(/\{(\d+)\}/g, (marcador, indice) => valores[indice] ?? marcador);

export default class ContatosAtivos extends LightningElement {
    label = {
        titulo: labelTitulo,
        erroLeitura: labelErroLeitura,
        carregando: labelCarregando,
        listaVazia: labelListaVazia,
        paginaAnterior: labelPaginaAnterior,
        proximaPagina: labelProximaPagina,
        limiteExcedido: labelLimiteExcedido
    };

    contaId;
    contatos; // undefined até a primeira resposta da conta atual
    podeInativar = false;
    limiteExcedido = false;
    erroLeitura = false;
    pagina = 1;
    salvando = false;
    inativacaoEmAndamento = false;
    resultadoWire;

    @api
    get recordId() {
        return this.contaId;
    }
    set recordId(valor) {
        if (valor === this.contaId) {
            return;
        }
        this.contaId = valor;
        this.contatos = undefined;
        this.podeInativar = false;
        this.limiteExcedido = false;
        this.erroLeitura = false;
        this.pagina = 1;
        this.resultadoWire = undefined;
    }

    @wire(getContatosAtivos, { accountId: '$contaId' })
    receberContatos(resultado) {
        this.resultadoWire = resultado;
        const { data, error } = resultado;
        if (data) {
            this.contatos = data.contatos.map((contato) => ({
                ...contato,
                tituloBotao: formatar(labelBotaoInativarContato, contato.nome)
            }));
            this.podeInativar = data.podeInativar === true;
            this.limiteExcedido = data.limiteExcedido === true;
            this.erroLeitura = false;
            this.ajustarPagina();
        } else if (error && !this.contatos) {
            // Com a lista já carregada, uma falha de atualização não a substitui.
            this.erroLeitura = true;
        }
    }

    get carregando() {
        return !this.contatos && !this.erroLeitura;
    }

    get temContatos() {
        return this.contatos?.length > 0;
    }

    get colunas() {
        return this.podeInativar ? COLUNAS_COM_ACAO : COLUNAS_LEITURA;
    }

    get totalPaginas() {
        return Math.max(1, Math.ceil((this.contatos?.length ?? 0) / TAMANHO_PAGINA));
    }

    get contatosDaPagina() {
        const inicio = (this.pagina - 1) * TAMANHO_PAGINA;
        return this.contatos.slice(inicio, inicio + TAMANHO_PAGINA);
    }

    get temPaginacao() {
        return this.totalPaginas > 1;
    }

    get naPrimeiraPagina() {
        return this.pagina === 1;
    }

    get naUltimaPagina() {
        return this.pagina === this.totalPaginas;
    }

    get paginaInfo() {
        return formatar(labelPaginaInfo, this.pagina, this.totalPaginas, this.contatos.length);
    }

    irParaPaginaAnterior() {
        this.pagina -= 1;
        this.ajustarPagina();
    }

    irParaProximaPagina() {
        this.pagina += 1;
        this.ajustarPagina();
    }

    async tratarAcaoDaLinha(event) {
        const { action, row } = event.detail;
        if (action.name !== ACAO_INATIVAR || this.inativacaoEmAndamento) {
            return;
        }
        this.inativacaoEmAndamento = true;
        // Guardado agora para atualizar a conta certa se o recordId mudar durante a gravação.
        const resultadoDaConta = this.resultadoWire;
        try {
            const confirmado = await LightningConfirm.open({
                label: labelConfirmacaoTitulo,
                message: formatar(labelConfirmacaoMensagem, row.nome),
                theme: 'warning'
            });
            if (!confirmado) {
                return;
            }
            this.salvando = true;
            await inativarContato({ contactId: row.id });
            this.removerDaLista(row.id);
            this.mostrarToast({
                title: labelTitulo,
                message: formatar(labelSucesso, row.nome),
                variant: 'success'
            });
            await this.atualizarDoServidor(resultadoDaConta, row.id);
        } catch (error) {
            this.mostrarToast({
                title: labelErroTitulo,
                message: error?.body?.message || labelErroGravacao,
                variant: 'error',
                mode: 'sticky'
            });
        } finally {
            this.salvando = false;
            this.inativacaoEmAndamento = false;
        }
    }

    removerDaLista(contactId) {
        this.contatos = this.contatos?.filter((contato) => contato.id !== contactId);
        this.ajustarPagina();
    }

    // Atualiza este card e avisa o LDS, para que outras telas não mostrem o contato como ativo.
    async atualizarDoServidor(resultado, contactId) {
        // allSettled: a falha de uma atualização não impede a outra nem vira erro da inativação.
        await Promise.allSettled([
            (async () => refreshApex(resultado))(),
            (async () => notifyRecordUpdateAvailable([{ recordId: contactId }]))()
        ]);
    }

    ajustarPagina() {
        this.pagina = Math.min(Math.max(1, this.pagina), this.totalPaginas);
    }

    mostrarToast(opcoes) {
        this.dispatchEvent(new ShowToastEvent(opcoes));
    }
}
