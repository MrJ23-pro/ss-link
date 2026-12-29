// El ejecutable `node` de la app: nodejs-mobile solo reparte la biblioteca. Va como `libsslink.so` porque Android solo
// deja ejecutar lo que viene en la carpeta de bibliotecas.

/* node::Start(int, char**), con el nombre que le da el compilador de C++: así no hacen falta las cabeceras de Node. */
extern int _ZN4node5StartEiPPc(int argc, char **argv);

int main(int argc, char **argv) {
  return _ZN4node5StartEiPPc(argc, argv);
}
