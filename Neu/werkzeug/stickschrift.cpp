// Liest die Buchstaben-Maske (RGBA roh), verfolgt die Striche und legt quer dazu einzelne Fäden. Ausgabe: RGBA roh, Z-fach größer.
#include <cstdio>
#include <cstdlib>
#include <cmath>
#include <vector>
#include <algorithm>
#include <map>
#include <set>
#include <random>
using namespace std; typedef vector<float> F; struct P{float x,y;};
int W,H,G=2,gw,gh; float Z; 
F blur(const F&a,int w,int h,float s){int r=ceil(s*3);F k(2*r+1);float t=0;for(int i=-r;i<=r;i++)t+=k[i+r]=exp(-i*i/(2*s*s));for(auto&x:k)x/=t;F b(a.size()),c(a.size());
 for(int y=0;y<h;y++)for(int x=0;x<w;x++){float v=0;for(int i=-r;i<=r;i++){int q=min(w-1,max(0,x+i));v+=k[i+r]*a[y*w+q];}b[y*w+x]=v;}
 for(int y=0;y<h;y++)for(int x=0;x<w;x++){float v=0;for(int i=-r;i<=r;i++){int q=min(h-1,max(0,y+i));v+=k[i+r]*b[q*w+x];}c[y*w+x]=v;}return c;}
float smp(const F&a,float x,float y){x=min(max(x,0.f),gw-1.01f);y=min(max(y,0.f),gh-1.01f);int i=x,j=y;float u=x-i,v=y-j;const float*p=&a[j*gw+i];return (1-v)*((1-u)*p[0]+u*p[1])+v*((1-u)*p[gw]+u*p[gw+1]);}
FILE*WG=0;float nx0(F&tx,F&ty,int i){return -ty[i];}float ny0(F&tx,F&ty,int i){return tx[i];}
int main(int c,char**v){if(c>6)WG=fopen(v[6],"w");W=atoi(v[1]);H=atoi(v[2]);Z=atof(v[3]);float EM=atof(v[4]);float pitch=atof(v[5])*EM; // in Quellpixeln
 vector<unsigned char> in(W*H*4);fread(in.data(),1,in.size(),stdin);gw=W*G;gh=H*G;F m(gw*gh);
 for(int y=0;y<gh;y++)for(int x=0;x<gw;x++){float fx=(x+.5f)/G-.5f,fy=(y+.5f)/G-.5f;int i=max(0,min(W-2,(int)floor(fx))),j=max(0,min(H-2,(int)floor(fy)));float u=min(1.f,max(0.f,fx-i)),w=min(1.f,max(0.f,fy-j));auto A=[&](int a,int b){return in[(b*W+a)*4+3]/255.f;};m[y*gw+x]=(1-w)*((1-u)*A(i,j)+u*A(i+1,j))+w*((1-u)*A(i,j+1)+u*A(i+1,j+1));}
 m=blur(m,gw,gh,1.5*G);
 int N=gw*gh;vector<unsigned char> b(N);for(int i=0;i<N;i++)b[i]=m[i]>.5;for(int x=0;x<gw;x++)b[x]=b[N-1-x]=0;for(int y=0;y<gh;y++)b[y*gw]=b[y*gw+gw-1]=0;
 // Komponenten
 vector<int> lab(N,0);int nl=0;vector<vector<int>> comp(1);for(int i=0;i<N;i++)if(b[i]&&!lab[i]){nl++;comp.push_back({});vector<int> st{i};lab[i]=nl;while(st.size()){int p=st.back();st.pop_back();comp[nl].push_back(p);for(int dy=-1;dy<=1;dy++)for(int dx=-1;dx<=1;dx++){int q=p+dy*gw+dx;if(b[q]&&!lab[q]){lab[q]=nl;st.push_back(q);}}}if(comp[nl].size()<(size_t)(EM*G*EM*G*.0016))for(int p:comp[nl])b[p]=0;}
 // Abstand zum Rand (Chamfer)
 F d(N);for(int i=0;i<N;i++)d[i]=b[i]?1e6:0;const float D=1.41421f;for(int y=1;y<gh-1;y++)for(int x=1;x<gw-1;x++){int i=y*gw+x;if(b[i])d[i]=min({d[i],d[i-1]+1,d[i-gw]+1,d[i-gw-1]+D,d[i-gw+1]+D});}for(int y=gh-2;y>0;y--)for(int x=gw-2;x>0;x--){int i=y*gw+x;if(b[i])d[i]=min({d[i],d[i+1]+1,d[i+gw]+1,d[i+gw+1]+D,d[i+gw-1]+D});}
 // Ausdünnen (Zhang-Suen)
 auto s=b;bool ch=true;while(ch){ch=false;for(int k=0;k<2;k++){vector<int> del;for(int y=1;y<gh-1;y++)for(int x=1;x<gw-1;x++){int i=y*gw+x;if(!s[i])continue;int p[8]={s[i-gw],s[i-gw+1],s[i+1],s[i+gw+1],s[i+gw],s[i+gw-1],s[i-1],s[i-gw-1]};int B=0,A=0;for(int q=0;q<8;q++){B+=p[q];A+=!p[q]&&p[(q+1)%8];}if(B<2||B>6||A!=1)continue;if(k==0?(p[0]&&p[2]&&p[4])||(p[2]&&p[4]&&p[6]):(p[0]&&p[2]&&p[6])||(p[0]&&p[4]&&p[6]))continue;del.push_back(i);}for(int i:del)s[i]=0;if(del.size())ch=true;}}
 int nb[8]={-gw,1,gw,-1,-gw-1,-gw+1,gw+1,gw-1};
 // Treppenecken weg
 for(int i=gw+1;i<N-gw-1;i++)if(s[i]){int p[8]={s[i-gw],s[i-gw+1],s[i+1],s[i+gw+1],s[i+gw],s[i+gw-1],s[i-1],s[i-gw-1]};if((p[0]&&p[2]&&!p[5]&&!p[4]&&!p[6])||(p[2]&&p[4]&&!p[7]&&!p[0]&&!p[6])||(p[4]&&p[6]&&!p[1]&&!p[0]&&!p[2])||(p[6]&&p[0]&&!p[3]&&!p[2]&&!p[4]))s[i]=0;}
 auto deg=[&](int i){int n=0;for(int k:nb)n+=s[i+k];return n;};
 vector<int> node(N,-1);vector<P> nc;vector<char> isJ;
 for(int i=0;i<N;i++)if(s[i]&&node[i]<0&&deg(i)>=3){int id=nc.size();vector<int> st{i};node[i]=id;float sx=0,sy=0;int n=0;while(st.size()){int p=st.back();st.pop_back();sx+=p%gw;sy+=p/gw;n++;for(int k:nb)if(s[p+k]&&node[p+k]<0&&deg(p+k)>=3){node[p+k]=id;st.push_back(p+k);}}nc.push_back({sx/n,sy/n});isJ.push_back(1);}
 for(int i=0;i<N;i++)if(s[i]&&node[i]<0&&deg(i)<=1){node[i]=nc.size();nc.push_back({(float)(i%gw),(float)(i/gw)});isJ.push_back(0);}
 struct E{int a,b;vector<P> p;bool dead=false;float len(){float l=0;for(size_t i=1;i<p.size();i++)l+=hypot(p[i].x-p[i-1].x,p[i].y-p[i-1].y);return l;}};vector<E> es;vector<char> used(N,0);
 auto tr=[&](int a,int start){E e;e.a=a;e.p.push_back(a>=0?nc[a]:P{(float)(start%gw),(float)(start/gw)});int p=start,pv=-1;while(true){used[p]=1;e.p.push_back({(float)(p%gw),(float)(p/gw)});int nx=-1,nn=-1;for(int k:nb){int q=p+k;if(!s[q]||q==pv)continue;if(node[q]>=0){if(!(node[q]==a&&e.p.size()<4))nn=node[q];}else if(!used[q]&&nx<0)nx=q;}if(nn>=0){e.b=nn;e.p.push_back(nc[nn]);break;}if(nx<0){e.b=-1;break;}pv=p;p=nx;}return e;};
 for(int i=0;i<N;i++)if(s[i]&&node[i]>=0)for(int k:nb){int q=i+k;if(s[q]&&node[q]<0&&!used[q])es.push_back(tr(node[i],q));}
 for(int i=0;i<N;i++)if(s[i]&&node[i]<0&&!used[i]){E e=tr(-1,i);e.b=-1;e.p.push_back(e.p[0]);es.push_back(e);}
 auto Rn=[&](P q){return smp(d,q.x,q.y);};
 // kurze Brücken zwischen Kreuzungen zusammenlegen
 vector<int> rep(nc.size());for(size_t i=0;i<rep.size();i++)rep[i]=i;auto fd=[&](int x){while(x>=0&&rep[x]!=x)x=rep[x];return x;};
 for(auto&e:es)if(e.a>=0&&e.b>=0&&isJ[e.a]&&isJ[e.b]&&e.a!=e.b&&e.len()<1.7*Rn(nc[e.a])){int x=fd(e.a),y=fd(e.b);if(x!=y){P q{(nc[x].x+nc[y].x)/2,(nc[x].y+nc[y].y)/2};rep[y]=x;nc[x]=q;}e.dead=true;}
 for(auto&e:es){e.a=fd(e.a);e.b=fd(e.b);if(e.a>=0)e.p.front()=nc[e.a];if(e.b>=0)e.p.back()=nc[e.b];}
 for(auto&e:es)if(!e.dead&&e.a>=0&&e.b>=0&&isJ[e.a]!=isJ[e.b]&&e.len()<1.45*Rn(isJ[e.a]?nc[e.a]:nc[e.b]))e.dead=true;
 // an Kreuzungen geradeaus weiter
 auto tan=[&](E&e,bool atA){float R=max(6.f,Rn(atA?e.p.front():e.p.back()));float l=0;int n=e.p.size();P o=atA?e.p[0]:e.p[n-1],q=o,h=o;bool hh=false;for(int i=1;i<n;i++){q=atA?e.p[i]:e.p[n-1-i];l=hypot(q.x-o.x,q.y-o.y);if(!hh&&l>.8*R){h=q;hh=true;}if(l>2.4*R)break;}if(!hh)h=o;float x=q.x-h.x,y=q.y-h.y,t=hypot(x,y);if(t<1){x=q.x-o.x;y=q.y-o.y;t=hypot(x,y)+1e-6;}return P{x/t,y/t};};
 map<int,vector<pair<int,bool>>> at;for(size_t i=0;i<es.size();i++)if(!es[i].dead){if(es[i].a>=0&&isJ[es[i].a])at[es[i].a].push_back({(int)i,true});if(es[i].b>=0&&isJ[es[i].b])at[es[i].b].push_back({(int)i,false});}
 map<pair<int,bool>,pair<int,bool>> lk;for(auto&kv:at){auto l=kv.second;vector<tuple<float,int,int>> c2;for(size_t i=0;i<l.size();i++)for(size_t j=i+1;j<l.size();j++){P a=tan(es[l[i].first],l[i].second),q=tan(es[l[j].first],l[j].second);c2.push_back({a.x*q.x+a.y*q.y,(int)i,(int)j});}sort(c2.begin(),c2.end());set<int> u;for(auto&t:c2){auto[f,i,j]=t;if(f>-.45||u.count(i)||u.count(j))continue;u.insert(i);u.insert(j);lk[l[i]]=l[j];lk[l[j]]=l[i];}}
 vector<vector<P>> st;vector<char> cl;set<int> done;
 auto walk=[&](int i,bool fromA){vector<P> o;bool closed=false;int i0=i;while(true){done.insert(i);auto p=es[i].p;if(!fromA)reverse(p.begin(),p.end());o.insert(o.end(),p.begin()+(o.empty()?0:1),p.end());auto it=lk.find({i,!fromA});if(it==lk.end())break;if(done.count(it->second.first)){closed=it->second.first==i0;break;}i=it->second.first;fromA=it->second.second;}st.push_back(o);cl.push_back(closed);};
 for(int pass=0;pass<2;pass++)for(size_t i=0;i<es.size();i++)if(!es[i].dead&&!done.count(i)){if(pass||!lk.count({(int)i,true}))walk(i,true);else if(!lk.count({(int)i,false}))walk(i,false);}
 // Punkte ohne Strich: Hauptachse
 set<int> has;for(auto&p:st)for(auto&q:p){int k=lab[(int)(q.y+.5)*gw+(int)(q.x+.5)];if(k)has.insert(k);}
 for(int k=1;k<=nl;k++)if(comp[k].size()>=(size_t)(EM*G*EM*G*.0016)&&!has.count(k)){double mx=0,my=0;for(int p:comp[k]){mx+=p%gw;my+=p/gw;}int n=comp[k].size();mx/=n;my/=n;double a=0,q=0,e=0;for(int p:comp[k]){double x=p%gw-mx,y=p/gw-my;a+=x*x;q+=x*y;e+=y*y;}double t=.5*atan2(2*q,a-e);vector<P> o;for(int i=-3;i<=3;i++)o.push_back({(float)(mx+i*cos(t)),(float)(my+i*sin(t))});st.push_back(o);cl.push_back(0);}
 fprintf(stderr,"Striche %zu Teile %d\n",st.size(),nl);
 // Fäden legen
 int ow=W*Z,oh=H*Z;F L(ow*oh,0),A(ow*oh,0);mt19937 rg(7);uniform_real_distribution<float> U(-1,1);float g2o=Z/G,pg=pitch*G;
 vector<int> ord(st.size());vector<float> ln;for(size_t i=0;i<st.size();i++){ord[i]=i;float l=0;for(size_t k=1;k<st[i].size();k++)l+=hypot(st[i][k].x-st[i][k-1].x,st[i][k].y-st[i][k-1].y);ln.push_back(l);}sort(ord.begin(),ord.end(),[&](int a,int q){return ln[a]>ln[q];});
 for(int oi:ord){auto p=st[oi];bool C=cl[oi]||(p.size()>20&&hypot(p[0].x-p.back().x,p[0].y-p.back().y)<2);
  // gleichmäßig abtasten (1 px), glätten
  auto rs=[&](const vector<P>&a,float stp){vector<P> o{a[0]};float ac=0;for(size_t i=1;i<a.size();i++){P u=a[i-1],w=a[i];float l=hypot(w.x-u.x,w.y-u.y);float t=stp-ac;while(t<=l&&l>0){o.push_back({u.x+(w.x-u.x)*t/l,u.y+(w.y-u.y)*t/l});t+=stp;}ac=l-(t-stp);}return o;};
  p=rs(p,1);if(p.size()<3)continue;
  auto sm=[&](vector<P> a,float sg){int r=ceil(sg*2.5),n=a.size();vector<P> o(n);for(int i=0;i<n;i++){int q=C?r:min({r,i,n-1-i});float t=0,x=0,y=0;for(int k=-q;k<=q;k++){int j=C?((i+k)%n+n)%n:i+k;float w=exp(-k*k/(2*sg*sg));t+=w;x+=w*a[j].x;y+=w*a[j].y;}o[i]={x/t,y/t};}return o;};
  float Rm=0;{vector<float> q;for(auto&z:p)q.push_back(Rn(z));sort(q.begin(),q.end());Rm=q[q.size()/2];}
  p=sm(p,max(3.f,Rm*.55f));
  if(!C)for(int e=0;e<2;e++){if(e)reverse(p.begin(),p.end());int n=p.size(),k=min(n-1,max(3,(int)(Rm*.9)));P a=p[n-1],q=p[n-1-k];float x=a.x-q.x,y=a.y-q.y,l=hypot(x,y)+1e-6;x/=l;y/=l;bool inJ=d[(int)a.y*gw+(int)a.x]>Rm*1.6;if(!inJ)for(int i=1;i<Rm*2.5;i++){P z{a.x+x*i,a.y+y*i};if(smp(m,z.x,z.y)<.5)break;p.push_back(z);}if(e)reverse(p.begin(),p.end());}
  p=sm(p,max(2.f,Rm*.3f));int n=p.size();vector<float> hl(n),hr(n),tx(n),ty(n);int kt=max(2,(int)(Rm*.45));
  for(int i=0;i<n;i++){P a=p[C?(i-kt+n)%n:max(0,i-kt)],q=p[C?(i+kt)%n:min(n-1,i+kt)];float x=q.x-a.x,y=q.y-a.y,l=hypot(x,y)+1e-6;tx[i]=x/l;ty[i]=y/l;}
  auto s1=[&](vector<float> a,float sg){int r=ceil(sg*2.5);vector<float> o(n);for(int i=0;i<n;i++){float t=0,q=0;for(int k=-r;k<=r;k++){int j=i+k;if(C)j=(j%n+n)%n;else if(j<0||j>=n)continue;float w=exp(-k*k/(2*sg*sg));t+=w;q+=w*a[j];}o[i]=q/t;}return o;};
  tx=s1(tx,Rm*.35);ty=s1(ty,Rm*.35);
  for(int i=0;i<n;i++){float l=hypot(tx[i],ty[i])+1e-6;tx[i]/=l;ty[i]/=l;float mx=Rm*1.16;for(int e=0;e<2;e++){float sg=e?1:-1,x=-ty[i]*sg,y=tx[i]*sg,h=0;while(h<mx&&smp(m,p[i].x+x*h,p[i].y+y*h)>.5)h+=.5;(e?hr:hl)[i]=h;}}
  hl=s1(hl,Rm*.22);hr=s1(hr,Rm*.22);
  float cut=EM*G*.005;for(int i=0;i<n;i++){float e=1;if(!C){float q=min(i,n-1-i)/(Rm*.75f);P z=i<n/2?p[0]:p[n-1];bool inJ=d[(int)z.y*gw+(int)z.x]>Rm*.75f;if(q<1&&!inJ)e=.45f+.55f*sqrt(max(0.f,1-(1-q)*(1-q)));}hl[i]=max(0.f,hl[i]-cut)*e;hr[i]=max(0.f,hr[i]-cut)*e;}
  if(WG){fprintf(WG,"S");int stp=max(2,(int)(Rm*.5));for(int i=0;i<n;i+=stp){if(i+stp>=n)i=n-1;fprintf(WG," %.1f %.1f %.1f %.1f",(p[i].x-nx0(tx,ty,i)*hl[i])/G,(p[i].y-ny0(tx,ty,i)*hl[i])/G,(p[i].x+nx0(tx,ty,i)*hr[i])/G,(p[i].y+ny0(tx,ty,i)*hr[i])/G);if(i==n-1)break;}fprintf(WG,"\n");}
  float slant=.20;for(float f=pg*.4;f<n-.5;f+=pg){int i=f;float nx=-ty[i],ny=tx[i];float j1=U(rg)*pg*.2,j2=U(rg)*pg*.2;if(hl[i]+hr[i]<1.5)continue;float a1=hl[i]+j1,a2=hr[i]+j2;
   float X1=(p[i].x-nx*a1-tx[i]*slant*a1)*g2o,Y1=(p[i].y-ny*a1-ty[i]*slant*a1)*g2o,X2=(p[i].x+nx*a2+tx[i]*slant*a2)*g2o,Y2=(p[i].y+ny*a2+ty[i]*slant*a2)*g2o;
   float dx=X2-X1,dy=Y2-Y1,len=hypot(dx,dy);dx/=len;dy/=len;float px=-dy,py=dx;float hw=pg*g2o*.76*(1+.08*U(rg)),tone=1+.085*U(rg),ph=U(rg)*3;if(px*tx[i]+py*ty[i]<0){px=-px;py=-py;}
   int x0=max(0.f,min(X1,X2)-hw-2),x1=min(ow-1.f,max(X1,X2)+hw+2),y0=max(0.f,min(Y1,Y2)-hw-2),y1=min(oh-1.f,max(Y1,Y2)+hw+2);
   for(int y=y0;y<=y1;y++)for(int x=x0;x<=x1;x++){float rx=x+.5f-X1,ry=y+.5f-Y1,t=rx*dx+ry*dy,q=rx*px+ry*py;float over=t<0?-t:t>len?t-len:0;float dd=sqrt(q*q+over*over);float al=min(1.f,max(0.f,hw-dd+.5f));if(al<=0)continue;
     float u=min(1.f,max(-1.f,q/hw)),tt=min(1.f,max(0.f,t/len))*2-1;
     // Normale: rund quer zum Faden, gewölbt längs
     float a=u*.46f,bb=tt*(.35f+.65f*tt*tt)*.92f;float nnx=px*a+dx*bb,nny=py*a+dy*bb,nz=sqrt(max(.10f,1-a*a-bb*bb*.8f));float nlen=sqrt(nnx*nnx+nny*nny+nz*nz);nnx/=nlen;nny/=nlen;nz/=nlen;
     float df=max(0.f,nnx*-.46f+nny*-.60f+nz*.655f);
     // Satinglanz: Faser glänzt quer zur Fadenrichtung (Kajiya)
     float tz=-bb,tl=sqrt(1+tz*tz);float th=(dx*-.253f+dy*-.33f+tz*.909f)/tl;float sp=pow(max(0.f,1-th*th),22);sp*=.65f+.35f*sqrt(max(0.f,1-u*u));
     float tw=sin(t/(hw*.95f)+u*1.9f+ph*2)*.5f+.5f;
     float edge=1-.34f*pow(fabs(u),4)-.34f*pow(fabs(tt),9);
     float lum=((.20f+.36f*df)*(.94f+.10f*tw)+.13f*sp*(.8f+.35f*tw))*edge*tone;
     int o=y*ow+x;L[o]=L[o]*(1-al)+lum*al;A[o]=A[o]+al*(1-A[o]);
   }
   // weicher Schatten auf dem Faden davor entsteht durch die Überlappung
  }}
 vector<unsigned char> out(ow*oh*4);for(int i=0;i<ow*oh;i++){float a=A[i],l=a>0?L[i]/max(a,1e-3f):.4f;int q=min(255.f,max(0.f,l*255));out[i*4]=out[i*4+1]=out[i*4+2]=q;out[i*4+3]=min(255.f,a*255);}fwrite(out.data(),1,out.size(),stdout);}
