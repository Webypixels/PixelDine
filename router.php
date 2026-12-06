<?php
declare(strict_types=1);
$path=parse_url($_SERVER['REQUEST_URI']??'/',PHP_URL_PATH)?:'/';
if(strpos($path,'/.pixeldine-data/')===0||strpos($path,'/.git/')===0||strpos($path,'/..')!==false||preg_match('#^/restaurant\.sqlite(?:-(?:wal|shm))?$#',$path)){http_response_code(404);exit;}
$file=realpath(__DIR__.$path);
if($path!=='/'&&$file!==false&&strpos($file,realpath(__DIR__).DIRECTORY_SEPARATOR)===0&&is_file($file))return false;
if($path==='/'||$path==='/index.php'){require __DIR__.'/index.php';return true;}
http_response_code(404);
