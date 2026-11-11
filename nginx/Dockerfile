FROM nginx:1.27-alpine
# *.template fayllari ishga tushganda envsubst bilan /etc/nginx/conf.d ga yoziladi
RUN rm -f /etc/nginx/conf.d/default.conf
COPY default.conf.template /etc/nginx/templates/default.conf.template
